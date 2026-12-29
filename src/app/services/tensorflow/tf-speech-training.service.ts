import { Injectable } from '@angular/core';
import type { SpeechCommandRecognizer, SpectrogramData, TransferSpeechCommandRecognizer } from '@tensorflow-models/speech-commands';
import { BehaviorSubject } from 'rxjs';
import type { SpeechModelExportOptions, SpeechTestResult, SpeechTrainingConfig, SpeechTrainingService, SpeechTrainingSettings, SpeechTrainingStatus, SpeechValidation } from '../../types/tensorflow/tf-speech-training.types';
import { SpeechCaptureHooks, TFSpeechCaptureService } from './tf-speech-capture.service';

@Injectable({ providedIn: 'root' })
export class TFSpeechTrainingService implements SpeechTrainingService {
  private readonly statusSubject = new BehaviorSubject<SpeechTrainingStatus>({
    phase: 'idle', message: 'Training is idle.', counts: {},
  });
  readonly status$ = this.statusSubject.asObservable();
  private config?: SpeechTrainingConfig;
  private base?: SpeechCommandRecognizer;
  private transfer?: TransferSpeechCommandRecognizer;
  private initialization?: Promise<void>;
  private trained = false;
  private trainedLabels?: string[];
  private results: SpeechTestResult[] = [];
  private validationConfidence = 0.9;
  private readonly minimumAccuracy = 0.9;
  private readonly requiredTests = 3;

  constructor(private readonly capture: TFSpeechCaptureService) {}
  get canTrain(): boolean { return !!this.transfer && !!this.config; }
  get canExportModel(): boolean { return this.trained && this.validation.passed; }
  get canTest(): boolean { return !!this.transfer && this.trained; }
  get testResults(): readonly SpeechTestResult[] { return [...this.results]; }
  get validation(): SpeechValidation {
    const counts: Record<string, number> = {};
    const accuracyByLabel: Record<string, number> = {};
    const labels = this.trainedLabels ?? [];
    for (const label of labels) {
      const samples = this.results.filter(result => result.expectedLabel === label);
      counts[label] = samples.length;
      const correct = samples.filter(result => result.matches && result.confidence >= this.validationConfidence).length;
      accuracyByLabel[label] = samples.length ? correct / samples.length : 0;
    }
    return {
      requiredPerLabel: this.requiredTests,
      confidenceThreshold: this.validationConfidence,
      minimumAccuracy: this.minimumAccuracy,
      counts,
      accuracyByLabel,
      passed: this.trained && labels.length >= 2 && labels.every(label =>
        counts[label] >= this.requiredTests && accuracyByLabel[label] >= this.minimumAccuracy),
    };
  }

  setValidationConfidence(value: number): void {
    this.requireAvailable();
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error('Validation confidence must be between 0% and 100%.');
    }
    this.validationConfidence = value;
    if (this.trained) this.update('trained', 'Validation threshold updated.');
  }
  get currentConfig(): SpeechTrainingConfig | undefined {
    return this.config ? { ...this.config, requiredLabels: this.config.requiredLabels && [...this.config.requiredLabels] } : undefined;
  }

  updateSettings(settings: SpeechTrainingSettings): void {
    this.requireTraining();
    this.requireAvailable();
    if (!Number.isInteger(settings.minimumExamples) || settings.minimumExamples < 1 ||
        !Number.isInteger(settings.epochs) || settings.epochs < 1 ||
        !Number.isFinite(settings.durationSec) || settings.durationSec <= 0) {
      throw new Error('Enter a positive sample count, epoch count and recording duration.');
    }
    this.config = { ...this.config!, ...settings };
    if (this.trained) this.results = [];
    this.update(this.trained ? 'trained' : 'needs-training', 'Training settings updated.');
  }

  initialize(config: SpeechTrainingConfig): Promise<void> {
    if (!config.modelName.trim() || !Number.isInteger(config.minimumExamples) || config.minimumExamples < 1 ||
        !Number.isInteger(config.epochs) || config.epochs < 1 || !Number.isFinite(config.durationSec) || config.durationSec <= 0 ||
        config.requiredLabels?.some(label => !label.trim()) ||
        (config.targetLabel != null && (!config.targetLabel.trim() ||
          (config.requiredLabels != null && !config.requiredLabels.includes(config.targetLabel))))) {
      return Promise.reject(new Error('Invalid speech training configuration.'));
    }
    if (this.config && (this.config.modelName !== config.modelName ||
        this.config.minimumExamples !== config.minimumExamples || this.config.epochs !== config.epochs ||
        this.config.durationSec !== config.durationSec ||
        this.config.targetLabel !== config.targetLabel ||
        JSON.stringify(this.config.requiredLabels ?? []) !== JSON.stringify(config.requiredLabels ?? []))) {
      return Promise.reject(new Error('This training service is already configured with different settings.'));
    }
    if (!this.initialization) {
      this.config = { ...config, ...(config.requiredLabels ? { requiredLabels: [...config.requiredLabels] } : {}) };
      this.initialization = this.prepare().catch((error: unknown) => {
        this.initialization = undefined;
        this.config = undefined;
        throw error;
      });
    }
    return this.initialization;
  }

  async recordSample(label: string, hooks?: SpeechCaptureHooks): Promise<void> {
    const { transfer, config } = this.requireTraining();
    if (!label.trim()) throw new Error('A sample label is required.');
    if (config.requiredLabels && !config.requiredLabels.includes(label)) throw new Error('Unknown sample label.');
    if (this.trainedLabels && !this.trainedLabels.includes(label)) {
      throw new Error('Start a new training session to change the model labels.');
    }
    this.requireAvailable();
    this.update('collecting', 'Recording an audio sample…');
    try {
      const sample = await this.capture.capture(this.captureConfig(), hooks);
      hooks?.onComplete?.();
      const normalized = window.speechCommands.utils.normalizeFloat32Array(sample.data);
      const dataset = new window.speechCommands.Dataset();
      dataset.addExample({ label, spectrogram: { data: normalized, frameSize: sample.frameSize } });
      transfer.loadExamples(dataset.serialize());
      this.trained = false;
      this.results = [];
      this.update('needs-training', 'Sample saved. Add more samples or train the model.');
    } catch (error: unknown) {
      if (hooks?.signal?.aborted) {
        this.update(this.trained ? 'trained' : 'needs-training', 'Recording cancelled.');
        throw error;
      }
      this.fail(error, 'Could not record an audio sample.');
      throw error;
    }
  }

  async trainModel(): Promise<void> {
    const { transfer, config } = this.requireTraining();
    this.requireAvailable();
    const counts = this.counts();
    const labels = config.requiredLabels ?? Object.keys(counts);
    if (labels.length < 2 || labels.some(label => (counts[label] ?? 0) < config.minimumExamples)) {
      throw new Error(`Record at least ${config.minimumExamples} samples for each of at least two labels first.`);
    }
    this.trained = false;
    this.results = [];
    this.update('training', 'Training the speech model…');
    try {
      await transfer.train({ epochs: config.epochs });
      this.trainedLabels = [...transfer.wordLabels()];
      this.trained = true;
      this.update('trained', 'Training complete. Test each sample group before exporting.');
    } catch (error: unknown) {
      this.fail(error, 'Could not train the speech model.');
      throw error;
    }
  }

  async exportModel(options: SpeechModelExportOptions = {}): Promise<void> {
    const { transfer, config } = this.requireTraining();
    this.requireAvailable();
    if (!this.trained) throw new Error('Train the model before exporting.');
    if (!this.canExportModel && !options.allowUnvalidated) {
      throw new Error('Complete and pass all validation tests or explicitly allow export with unvalidated results.');
    }
    await transfer.save(`downloads://${config.modelName}`);
    const blob = new Blob([JSON.stringify(transfer.getMetadata(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'metadata.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async testSample(expectedLabel: string, hooks?: SpeechCaptureHooks): Promise<SpeechTestResult> {
    const { transfer } = this.requireTraining();
    this.requireAvailable();
    if (!this.trained) throw new Error('Train the model before testing it.');
    const labels = transfer.wordLabels();
    if (!labels.includes(expectedLabel)) throw new Error('The expected label is not in the trained model.');

    this.update('testing', 'Recording and testing a fresh microphone sample…');
    try {
      const sample = await this.capture.capture(this.captureConfig(), hooks);
      hooks?.onComplete?.();
      const windows = this.testWindows(sample);
      const { minimumFrames, frameSize } = this.captureConfig();
      // A transfer recognizer does not initialize the base recognizer's flat-input
      // size after training. Pass a shaped tensor for offline inference instead.
      const windowSize = minimumFrames * frameSize;
      const windowData = new Float32Array(windows.length * windowSize);
      windows.forEach((data, index) => windowData.set(data, index * windowSize));
      const input = window.tf.tensor4d(windowData, [windows.length, minimumFrames, frameSize, 1]);
      let result: Awaited<ReturnType<typeof transfer.recognize>>;
      try {
        result = await transfer.recognize(input);
      } finally {
        input.dispose();
      }
      const predictions = Array.isArray(result.scores) ? result.scores : [result.scores];
      if (predictions.length !== windows.length || predictions.some(scores => scores.length !== labels.length)) {
        throw new Error('The model returned an unexpected set of scores.');
      }
      if (predictions.some(scores => scores.some(score => !Number.isFinite(score) || score < 0 || score > 1))) {
        throw new Error('The model returned invalid confidence scores.');
      }
      // Evaluate the strongest target prediction across overlapping windows, as a
      // continuously listening detector would. This also exposes false triggers.
      const targetIndex = this.config?.targetLabel ? labels.indexOf(this.config.targetLabel) : -1;
      const scores = targetIndex < 0 ? predictions[0] : predictions.reduce((best, current) =>
        current[targetIndex] > best[targetIndex] ? current : best);
      let best = 0;
      for (let i = 1; i < scores.length; i++) {
        if (scores[i] > scores[best]) best = i;
      }
      const predictedLabel = labels[best];
      const outcome: SpeechTestResult = {
        expectedLabel,
        predictedLabel,
        confidence: scores[best],
        expectedConfidence: scores[labels.indexOf(expectedLabel)],
        matches: predictedLabel === expectedLabel,
      };
      this.results.push(outcome);
      this.update('trained', 'Test sample evaluated. The training dataset is unchanged.');
      return outcome;
    } catch (error: unknown) {
      if (hooks?.signal?.aborted) {
        this.update('trained', 'Test cancelled.');
        throw error;
      }
      this.fail(error, 'Could not test the audio sample.');
      throw error;
    }
  }

  clearTests(): void {
    this.requireAvailable();
    this.results = [];
    if (this.trained) this.update('trained', 'Validation results cleared.');
  }

  private captureConfig() {
    if (!this.base || !this.config) throw new Error('Initialize speech training first.');
    const { fftSize, sampleRateHz } = this.base.params();
    const shape = this.base.modelInputShape();
    if (!fftSize || !sampleRateHz || !shape[1] || !shape[2]) throw new Error('Invalid speech model input shape.');
    return {
      fftSize, sampleRateHz, frameSize: shape[2], minimumFrames: shape[1], durationSec: this.config.durationSec,
    };
  }

  private testWindows(sample: SpectrogramData): Float32Array[] {
    const { minimumFrames, frameSize } = this.captureConfig();
    const totalFrames = sample.data.length / frameSize;
    if (!Number.isInteger(totalFrames) || totalFrames < minimumFrames) throw new Error('Audio window is too short.');
    const windows: Float32Array[] = [];
    const hop = Math.max(1, Math.round(minimumFrames * 0.5));
    for (let start = 0; start + minimumFrames <= totalFrames; start += hop) {
      windows.push(window.speechCommands.utils.normalizeFloat32Array(
        sample.data.slice(start * frameSize, (start + minimumFrames) * frameSize),
      ));
    }
    return windows;
  }

  private async prepare(): Promise<void> {
    this.update('loading', 'Loading the TensorFlow model for training…');
    try {
      await window.tf.ready();
      this.base = window.speechCommands.create('BROWSER_FFT');
      await this.base.ensureModelLoaded();
      this.transfer = this.base.createTransfer(this.config!.modelName);
      this.update('needs-training', 'Record labeled samples, then train the model.');
    } catch (error: unknown) {
      this.fail(error, 'Could not load the TensorFlow model for training.');
      throw error;
    }
  }

  private requireTraining(): { transfer: TransferSpeechCommandRecognizer; config: SpeechTrainingConfig } {
    if (!this.transfer || !this.config) throw new Error('Initialize speech training first.');
    return { transfer: this.transfer, config: this.config };
  }

  private requireAvailable(): void {
    const phase = this.statusSubject.value.phase;
    if (phase === 'collecting' || phase === 'training' || phase === 'testing') throw new Error('Speech training is busy.');
  }

  private counts(): Record<string, number> {
    return this.transfer && !this.transfer.isDatasetEmpty() ? this.transfer.countExamples() : {};
  }

  private update(phase: SpeechTrainingStatus['phase'], message: string): void {
    this.statusSubject.next({ phase, message, counts: this.counts() });
  }

  private fail(error: unknown, context: string): void {
    this.update('error', `${context}${error instanceof Error ? ` ${error.message}` : ''}`);
  }
}
