import { Injectable } from '@angular/core';
import {
  BehaviorSubject,
  Subject,
} from 'rxjs';
import type {
  SpeechCommandRecognizer,
  TransferSpeechCommandRecognizer,
} from '@tensorflow-models/speech-commands';

export type WakeWordPhase = 'loading' | 'needs-training' | 'collecting' | 'training' | 'trained' | 'ready' | 'error';

export interface WakeWordStatus {
  phase: WakeWordPhase;
  message: string;
  wakeExamples: number;
  noiseExamples: number;
}

@Injectable({ providedIn: 'root' })
export class WakeWordService {
  readonly MINIMUM_EXAMPLES = 8;

  private readonly modelName = 'eva-wake-word';
  private readonly wakeLabel = 'wake_word';
  private readonly noiseLabel = '_background_noise_';
  private readonly wakeThreshold = 0.9;
  private readonly statusSubject = new BehaviorSubject<WakeWordStatus>({
    phase: 'loading',
    message: 'Loading the wake-word model…',
    wakeExamples: 0,
    noiseExamples: 0,
  });
  private readonly wakeWordSubject = new Subject<void>();

  readonly status$ = this.statusSubject.asObservable();
  readonly wakeWordDetected$ = this.wakeWordSubject.asObservable();

  get canExportModel(): boolean {
    return this.transferRecognizer !== undefined && this.hasTrainedTransferModel;
  }

  get canTrain(): boolean {
    return this.transferRecognizer !== undefined;
  }

  private baseRecognizer?: SpeechCommandRecognizer;
  private recognizer?: SpeechCommandRecognizer;
  private transferRecognizer?: TransferSpeechCommandRecognizer;
  private hasTrainedTransferModel = false;
  private hasActiveModel = false;
  private initialization?: Promise<void>;
  private starting = false;
  private handlingWakeWord = false;

  initialize(): Promise<void> {
    if (!this.initialization) {
      this.initialization = this.loadModel();
    }
    return this.initialization;
  }

  async prepareForTraining(): Promise<void> {
    if (!this.transferRecognizer) {
      this.setStatus('loading', 'Loading the TensorFlow model for training…');
      try {
        await window.tf.ready();
        this.baseRecognizer = window.speechCommands.create('BROWSER_FFT');
        await this.baseRecognizer.ensureModelLoaded();
        this.transferRecognizer = this.baseRecognizer.createTransfer(this.modelName);
      } catch (error: unknown) {
        this.setError(error, 'Could not load the TensorFlow model for training.');
        throw error;
      }
    }

    if (this.statusSubject.value.phase !== 'collecting' &&
        this.statusSubject.value.phase !== 'training') {
      this.updateExampleCounts(
        'needs-training',
        'Record wake-word and quiet samples, then train and export the model.',
      );
    }
  }

  async collectExample(kind: 'wake' | 'noise'): Promise<void> {
    await this.prepareForTraining();
    const recognizer = this.requireTransferRecognizer();
    if (this.statusSubject.value.phase === 'collecting') {
      return;
    }

    this.setStatus('collecting', kind === 'wake'
      ? 'Say “Hey EVA” or “EVA” when recording starts…'
      : 'Stay quiet while a background-noise sample is recorded…');
    try {
      await recognizer.collectExample(
        kind === 'wake' ? this.wakeLabel : this.noiseLabel,
        { durationSec: 1.5 },
      );
      this.hasTrainedTransferModel = false;
      this.updateExampleCounts('needs-training', 'Sample saved. Add more samples or train the wake word.');
    } catch (error: unknown) {
      this.setError(error, 'Could not record an audio sample.');
      throw error;
    }
  }

  async trainModel(): Promise<void> {
    await this.prepareForTraining();
    const recognizer = this.requireTransferRecognizer();
    if (recognizer.isDatasetEmpty()) {
      throw new Error('Record wake-word and background-noise samples first.');
    }
    const counts = recognizer.countExamples();
    if ((counts[this.wakeLabel] ?? 0) < this.MINIMUM_EXAMPLES ||
        (counts[this.noiseLabel] ?? 0) < this.MINIMUM_EXAMPLES) {
      throw new Error(`Record at least ${this.MINIMUM_EXAMPLES} wake-word and background-noise samples first.`);
    }

    this.setStatus('training', 'Training the wake-word model…');
    try {
      await recognizer.train({ epochs: 25 });
      this.hasTrainedTransferModel = true;
      this.setStatus('trained', 'Training complete. Export the model to use it in the app.');
    } catch (error: unknown) {
      this.setError(error, 'Could not train the wake-word model.');
      throw error;
    }
  }

  async exportModel(): Promise<void> {
    const recognizer = this.transferRecognizer;
    if (!recognizer || !this.hasTrainedTransferModel) {
      throw new Error('Train the wake-word model before exporting it.');
    }

    await recognizer.save('downloads://eva-wake-word');
    this.downloadMetadata(recognizer.getMetadata());
  }

  async pause(): Promise<void> {
    const recognizers = new Set([this.recognizer, this.transferRecognizer]);
    for (const recognizer of recognizers) {
      if (recognizer?.isListening()) {
        await recognizer.stopListening();
      }
    }
  }

  async resume(): Promise<void> {
    await this.initialize();
    const recognizer = this.recognizer;
    if (!recognizer || !this.hasActiveModel ||
        recognizer.isListening() || this.starting || this.handlingWakeWord) {
      return;
    }

    if (this.statusSubject.value.phase !== 'ready') {
      this.setStatus('ready', 'Wake-word listening is active.');
    }

    this.starting = true;
    try {
      await recognizer.listen(async (result) => {
        const labels = recognizer.wordLabels();
        const wakeIndex = labels.indexOf(this.wakeLabel);
        if (wakeIndex < 0 || Array.isArray(result.scores) ||
            result.scores[wakeIndex] < this.wakeThreshold) {
          return;
        }
        void this.onWakeWordDetected();
      }, {
        probabilityThreshold: 0.75,
        suppressionTimeMillis: 2000,
      });
    } catch (error: unknown) {
      this.setError(error, 'Could not start wake-word listening. Check microphone permission and try again.');
      throw error;
    } finally {
      this.starting = false;
    }
  }

  async stop(): Promise<void> {
    await this.pause();
  }

  private async loadModel(): Promise<void> {
    try {
      await window.tf.ready();
      const modelUrl = this.assetUrl('model.json');
      const metadataUrl = this.assetUrl('metadata.json');
      const packagedModel = await fetch(modelUrl, { method: 'HEAD' });
      const packagedMetadata = await fetch(metadataUrl, { method: 'HEAD' });
      if (!packagedModel.ok || !packagedMetadata.ok) {
        throw new Error('No packaged model found. Train and export one to public/assets/wake-word/.');
      }

      this.recognizer = window.speechCommands.create(
        'BROWSER_FFT',
        undefined,
        modelUrl,
        metadataUrl,
      );
      await this.recognizer.ensureModelLoaded();
      this.hasActiveModel = true;
      this.setStatus('ready', 'Packaged wake-word model loaded.');
    } catch (error: unknown) {
      this.setError(error, 'Could not load the TensorFlow speech model.');
      throw error;
    }
  }

  private async onWakeWordDetected(): Promise<void> {
    if (this.handlingWakeWord) {
      return;
    }

    this.handlingWakeWord = true;
    try {
      await this.pause();
      this.wakeWordSubject.next();
    } catch (error: unknown) {
      this.setError(error, 'Could not hand off audio to speech recognition.');
    } finally {
      this.handlingWakeWord = false;
    }
  }

  private requireTransferRecognizer(): TransferSpeechCommandRecognizer {
    if (!this.transferRecognizer) {
      throw new Error('Wake-word model is not initialized.');
    }
    return this.transferRecognizer;
  }

  private assetUrl(fileName: string): string {
    return new URL(`assets/wake-word/${fileName}`, document.baseURI).toString();
  }

  private downloadMetadata(metadata: object): void {
    const blob = new Blob([JSON.stringify(metadata, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'metadata.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private updateExampleCounts(phase: WakeWordPhase, message: string): void {
    const recognizer = this.transferRecognizer;
    const counts = recognizer && !recognizer.isDatasetEmpty()
      ? recognizer.countExamples()
      : {};
    this.statusSubject.next({
      phase,
      message,
      wakeExamples: counts[this.wakeLabel] ?? 0,
      noiseExamples: counts[this.noiseLabel] ?? 0,
    });
  }

  private setStatus(phase: WakeWordPhase, message: string): void {
    this.statusSubject.next({ ...this.statusSubject.value, phase, message });
  }

  private setError(error: unknown, context: string): void {
    const detail = error instanceof Error ? ` ${error.message}` : '';
    this.setStatus('error', `${context}${detail}`);
  }
}
