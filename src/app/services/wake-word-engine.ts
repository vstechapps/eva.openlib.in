import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import type { WakeWordEngineApi, WakeWordPhase, WakeWordStatus } from '../models/wake-word.types';
import { TFSpeechRecognitionService } from './tensorflow/tf-speech-recognition.service';

@Injectable({ providedIn: 'root' })
export class WakeWordEngine implements WakeWordEngineApi {
  private readonly statusSubject = new BehaviorSubject<WakeWordStatus>({
    phase: 'idle', message: 'Wake-word listening is idle.',
  });
  private readonly detectedSubject = new Subject<void>();
  readonly status$ = this.statusSubject.asObservable();
  readonly wakeWordDetected$ = this.detectedSubject.asObservable();

  private readonly wakeLabel = 'wake_word';
  private readonly wakeThreshold = 0.75;
  private initialization?: Promise<void>;
  private lifecycle: Promise<void> = Promise.resolve();
  private generation = 0;
  private handling = false;

  constructor(private readonly recognition: TFSpeechRecognitionService) {}

  initialize(): Promise<void> {
    if (!this.initialization) {
      const modelDirectory = this.modelDirectory();
      this.setStatus('loading', `Loading the ${modelDirectory === 'mobile' ? 'mobile' : 'desktop'} wake-word model…`);
      const assetUrl = (file: string) => new URL(
        `assets/wake-word/${modelDirectory ? `${modelDirectory}/` : ''}${file}`,
        document.baseURI,
      ).toString();
      this.initialization = this.recognition.loadModel({
        modelUrl: assetUrl('model.json'),
        metadataUrl: assetUrl('metadata.json'),
      }).then(async () => {
        await this.recognition.warmUp();
        if (this.statusSubject.value.phase === 'loading') {
          this.setStatus('ready', 'Wake-word model loaded.');
        }
      }).catch((error: unknown) => {
        this.initialization = undefined;
        this.fail(error, 'Could not load the wake-word model.');
        throw error;
      });
    }
    return this.initialization;
  }

  start(): Promise<void> { return this.resume(); }

  resume(): Promise<void> {
    const generation = this.generation;
    return this.enqueue(async () => {
      if (generation !== this.generation || this.handling) return;
      await this.initialize();
      if (generation !== this.generation || this.handling || this.recognition.isRecognizing) return;
      try {
        await this.recognition.recognize(result => {
          if ((result.scores[this.wakeLabel] ?? 0) >= this.wakeThreshold) {
            void this.onDetected();
          }
        }, { probabilityThreshold: 0.75, suppressionTimeMillis: 2000 });
        if (generation === this.generation) this.setStatus('listening', 'Wake-word listening is active.');
      } catch (error: unknown) {
        this.fail(error, 'Could not start wake-word listening. Check microphone permission and try again.');
        throw error;
      }
    });
  }

  pause(): Promise<void> {
    this.generation++;
    return this.enqueue(async () => {
      await this.recognition.stop();
      if (this.recognition.isReady) this.setStatus('ready', 'Wake-word listening is paused.');
    });
  }

  stop(): Promise<void> {
    this.generation++;
    return this.enqueue(async () => {
      await this.recognition.stop();
      this.setStatus('idle', 'Wake-word listening is stopped.');
    });
  }

  private async onDetected(): Promise<void> {
    if (this.handling) return;
    this.handling = true;
    const paused = this.pause();
    const generation = this.generation;
    try {
      await paused;
      if (generation !== this.generation) return;
      this.setStatus('triggered', 'Wake word detected.');
      this.detectedSubject.next();
    } catch (error: unknown) {
      this.fail(error, 'Could not hand off audio to speech recognition.');
    } finally {
      this.handling = false;
    }
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const next = this.lifecycle.then(operation);
    this.lifecycle = next.catch(() => {});
    return next;
  }

  private modelDirectory(): 'mobile' | '' {
    const userAgent = navigator.userAgent;
    const isIPadOS = /Macintosh/.test(userAgent) && navigator.maxTouchPoints > 1;
    const isMobile = /Android|iPhone|iPad|iPod|IEMobile|Windows Phone|Opera Mini/i.test(userAgent) || isIPadOS;
    return isMobile ? 'mobile' : '';
  }

  private setStatus(phase: WakeWordPhase, message: string): void {
    this.statusSubject.next({ phase, message });
  }

  private fail(error: unknown, context: string): void {
    this.setStatus('error', `${context}${error instanceof Error ? ` ${error.message}` : ''}`);
  }
}
