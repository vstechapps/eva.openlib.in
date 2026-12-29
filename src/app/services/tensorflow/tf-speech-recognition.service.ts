import { Injectable } from '@angular/core';
import type { SpeechCommandRecognizer } from '@tensorflow-models/speech-commands';
import type {
  SpeechModelConfig, SpeechRecognitionOptions, SpeechRecognitionResult, SpeechRecognitionService,
} from '../../types/tensorflow/tf-speech-recognition.types';

@Injectable({ providedIn: 'root' })
export class TFSpeechRecognitionService implements SpeechRecognitionService {
  private recognizer?: SpeechCommandRecognizer;
  private modelKey?: string;
  private queue: Promise<void> = Promise.resolve();

  get isReady(): boolean { return !!this.recognizer; }
  get isRecognizing(): boolean { return this.recognizer?.isListening() ?? false; }

  loadModel(config: SpeechModelConfig): Promise<void> {
    const { modelUrl, metadataUrl } = config;
    return this.enqueue(async () => {
      const key = JSON.stringify([modelUrl, metadataUrl]);
      if (this.modelKey === key && this.recognizer) return;
      if (this.isRecognizing) throw new Error('Stop recognition before loading another model.');
      await window.tf.ready();
      const model = window.speechCommands.create('BROWSER_FFT', undefined, modelUrl, metadataUrl);
      // ensureModelLoaded also warms the underlying browser FFT model.
      await model.ensureModelLoaded();
      this.recognizer = model;
      this.modelKey = key;
    });
  }

  warmUp(): Promise<void> {
    return this.enqueue(async () => {
      if (!this.recognizer) throw new Error('Load a speech model before warming it up.');
      await this.recognizer.ensureModelLoaded();
    });
  }

  recognize(onResult: (result: SpeechRecognitionResult) => void, options: SpeechRecognitionOptions = {}): Promise<void> {
    return this.enqueue(async () => {
      const model = this.recognizer;
      if (!model) throw new Error('Load a speech model before recognizing.');
      if (model.isListening()) return;
      const labels = model.wordLabels();
      await model.listen(async result => {
        if (Array.isArray(result.scores)) return;
        const scores: Record<string, number> = {};
        let best = 0;
        for (let i = 0; i < labels.length; i++) {
          scores[labels[i]] = result.scores[i];
          if (result.scores[i] > result.scores[best]) best = i;
        }
        if (labels.length) onResult({ label: labels[best], confidence: result.scores[best], scores });
      }, options);
    });
  }

  stop(): Promise<void> {
    return this.enqueue(async () => {
      if (this.recognizer?.isListening()) await this.recognizer.stopListening();
    });
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const next = this.queue.then(operation);
    this.queue = next.catch(() => {});
    return next;
  }
}
