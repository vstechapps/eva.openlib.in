import { ChangeDetectorRef, Component, NgZone, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import type { SpeechTestResult, SpeechTrainingConfig, SpeechTrainingSettings, SpeechTrainingStatus } from '../../types/tensorflow/tf-speech-training.types';
import { TFSpeechTrainingService } from '../../services/tensorflow/tf-speech-training.service';

@Component({
  selector: 'wake-word-training',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './training.component.html',
  styleUrl: './training.component.css',
})
export class TrainingComponent implements OnDestroy {
  readonly trainingConfig: SpeechTrainingConfig = {
    modelName: 'speech-model',
    minimumExamples: 8,
    epochs: 25,
    durationSec: 1.5,
    requiredLabels: ['wake_word', 'negative_word', '_background_noise_'],
    targetLabel: 'wake_word',
  };
  settings: SpeechTrainingSettings = { minimumExamples: 8, epochs: 25, durationSec: 1.5 };
  testTarget = 12;
  confidenceThreshold = 90;
  allowUnvalidatedExport = false;
  exportMessage = '';
  status: SpeechTrainingStatus = {
    phase: 'loading',
    message: 'Preparing the training model…',
    counts: {},
  };
  operationMessage = '';
  captureStage: 'permission' | 'countdown' | 'starting' | 'recording' | 'processing' | null = null;
  captureLabel = '';
  captureMode: 'Sample' | 'Test' = 'Sample';
  countdown = 3;
  windowSeconds = 1;
  private destroyed = false;
  private cancelled = false;
  private countdownTimer?: ReturnType<typeof setTimeout>;
  private finishDelay?: () => void;
  private captureController?: AbortController;

  private readonly statusSubscription: Subscription;

  constructor(
    readonly trainingService: TFSpeechTrainingService,
    private readonly zone: NgZone,
    private readonly changeDetector: ChangeDetectorRef,
  ) {
    const current = this.trainingService.currentConfig;
    if (current) Object.assign(this.trainingConfig, current);
    this.settings = {
      minimumExamples: this.trainingConfig.minimumExamples,
      epochs: this.trainingConfig.epochs,
      durationSec: this.trainingConfig.durationSec,
    };
    this.confidenceThreshold = this.trainingService.validation.confidenceThreshold * 100;
    this.statusSubscription = this.trainingService.status$.subscribe((status) => {
      this.updateView(() => { this.status = status; });
    });
    void this.trainingService.initialize(this.trainingConfig)
      .catch((error: unknown) => this.reportError('Could not prepare model training.', error));
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.captureController?.abort();
    if (this.countdownTimer) clearTimeout(this.countdownTimer);
    this.finishDelay?.();
    this.statusSubscription.unsubscribe();
  }

  get isBusy(): boolean {
    return this.captureStage !== null || this.status.phase === 'loading' ||
      this.status.phase === 'collecting' ||
      this.status.phase === 'training' || this.status.phase === 'testing';
  }

  get validTestSettings(): boolean {
    return Number.isInteger(this.testTarget) && this.testTarget >= 9 && this.testTarget <= 50 &&
      Number.isFinite(this.confidenceThreshold) && this.confidenceThreshold >= 0 && this.confidenceThreshold <= 100;
  }

  get validTrainingSettings(): boolean {
    return Number.isInteger(this.settings.minimumExamples) && this.settings.minimumExamples >= 1 &&
      this.settings.minimumExamples <= 1000 && Number.isInteger(this.settings.epochs) &&
      this.settings.epochs >= 1 && this.settings.epochs <= 500 &&
      Number.isFinite(this.settings.durationSec) && this.settings.durationSec >= 1 && this.settings.durationSec <= 10;
  }

  get matchedTests(): number {
    return this.testResults.filter(result => this.isMatch(result)).length;
  }

  get testResults(): readonly SpeechTestResult[] { return this.trainingService.testResults; }
  get validation() { return this.trainingService.validation; }

  updateThreshold(value: number): void {
    if (!Number.isFinite(value) || value < 0 || value > 100 || this.isBusy) return;
    this.allowUnvalidatedExport = false;
    this.trainingService.setValidationConfidence(value / 100);
  }

  isMatch(result: SpeechTestResult): boolean {
    return result.matches && result.confidence * 100 >= this.confidenceThreshold;
  }

  applySettings(): void {
    if (!this.validTrainingSettings || this.isBusy) return;
    try {
      this.trainingService.updateSettings(this.settings);
      Object.assign(this.trainingConfig, this.settings);
      this.operationMessage = 'Training settings applied. Existing samples are retained.';
    } catch (error: unknown) {
      this.reportError('Could not apply training settings.', error);
    }
  }

  async testSample(label: string): Promise<void> {
    if (this.isBusy || !this.validTestSettings) return;
    this.allowUnvalidatedExport = false;
    await this.capture(label, 'Test', async hooks => {
      await this.trainingService.testSample(label, hooks);
    }, 'Audio test failed.');
  }

  clearTests(): void {
    this.allowUnvalidatedExport = false;
    this.trainingService.clearTests();
  }

  displayLabel(label: string): string {
    return ({
      wake_word: 'Actual Word',
      negative_word: 'Negative Word',
      _background_noise_: 'Noise',
    } as Record<string, string>)[label] ?? label.replace(/_/g, ' ').trim();
  }

  get captureInstruction(): string {
    if (this.captureLabel === 'Actual Word') return 'Say Actual Word';
    if (this.captureLabel === 'Negative Word') return 'Say Negative Word';
    return 'Stay quiet';
  }

  get statusMessage(): string {
    return this.friendlyMessage(this.status.message);
  }

  cancelCapture(): void {
    if (this.captureStage !== 'permission' && this.captureStage !== 'countdown') return;
    this.cancelled = true;
    this.captureController?.abort();
    if (this.countdownTimer) clearTimeout(this.countdownTimer);
    this.finishDelay?.();
  }

  async recordSample(label: string): Promise<void> {
    if (this.isBusy || !this.trainingService.canTrain) return;
    await this.capture(label, 'Sample', async hooks => {
      await this.trainingService.recordSample(label, hooks);
    }, 'Sample recording failed.');
  }

  private async capture(
    label: string, mode: 'Sample' | 'Test',
    action: (hooks: import('../../services/tensorflow/tf-speech-capture.service').SpeechCaptureHooks) => Promise<void>, errorMessage: string,
  ): Promise<void> {
    this.captureLabel = this.displayLabel(label);
    this.captureMode = mode;
    this.cancelled = false;
    this.windowSeconds = this.trainingConfig.durationSec;
    this.operationMessage = '';
    this.captureStage = 'permission';
    const controller = new AbortController();
    this.captureController = controller;
    try {
      await action({
        signal: controller.signal,
        onReady: async () => {
          if (this.destroyed || this.cancelled) return;
          this.updateView(() => { this.captureStage = 'countdown'; this.countdown = 3; });
          while (this.countdown > 0) {
            await new Promise<void>(resolve => {
              this.finishDelay = resolve;
              this.countdownTimer = setTimeout(resolve, 1000);
            });
            this.finishDelay = undefined;
            this.countdownTimer = undefined;
            if (this.destroyed || this.cancelled) return;
            this.updateView(() => { this.countdown--; });
          }
          this.updateView(() => { this.captureStage = 'starting'; });
        },
        onStart: () => this.updateView(() => { this.captureStage = 'recording'; }),
        onComplete: () => this.updateView(() => { this.captureStage = 'processing'; }),
      });
    } catch (error: unknown) {
      if (!controller.signal.aborted) this.reportError(errorMessage, error);
    } finally {
      this.updateView(() => {
        this.captureController = undefined;
        this.captureStage = null;
      });
    }
  }

  trainModel(): void {
    this.allowUnvalidatedExport = false;
    void this.trainingService.trainModel()
      .then(() => {
        this.updateView(() => { this.operationMessage = 'Training complete. Test every group before exporting.'; });
      })
      .catch((error: unknown) => this.reportError('Model training failed.', error));
  }

  async exportModel(): Promise<void> {
    if (this.isBusy || !this.validTestSettings || (!this.trainingService.canExportModel && !this.allowUnvalidatedExport)) return;
    this.exportMessage = 'Preparing model downloads…';
    try {
      await this.trainingService.exportModel({ allowUnvalidated: this.allowUnvalidatedExport });
      this.updateView(() => {
        this.allowUnvalidatedExport = false;
        this.exportMessage = 'Move the downloaded files to the app’s model assets folder. Rename the model JSON to model.json and keep shard filenames unchanged.';
      });
    } catch (error: unknown) {
      this.updateView(() => {
        this.exportMessage = `Model export failed. ${error instanceof Error ? error.message : ''}`;
      });
      console.error('Model export failed.', error);
    }
  }

  private reportError(context: string, error: unknown): void {
    const detail = error instanceof DOMException && error.name === 'NotAllowedError'
      ? ' Microphone access was denied. Allow microphone access in your browser and try again.'
      : error instanceof DOMException && error.name === 'NotFoundError'
        ? ' No microphone was found. Connect a microphone and try again.'
        : error instanceof Error ? ` ${this.friendlyMessage(error.message)}` : '';
    this.updateView(() => { this.operationMessage = `${context}${detail}`; });
    console.error(context, error);
  }

  private updateView(action: () => void): void {
    if (this.destroyed) return;
    this.zone.run(() => {
      action();
      this.changeDetector.markForCheck();
    });
  }

  private friendlyMessage(message: string): string {
    return message
      .replace(/eva-wake-word/gi, 'speech-model')
      .replace(/_background_noise_|wake_word|negative_word/g, label => this.displayLabel(label))
      .replace(/wake[ -]word/gi, 'actual word')
      .replace(/\bEVA\b/gi, 'Hello World');
  }
}
