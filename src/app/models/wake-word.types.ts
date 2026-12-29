import type { Observable } from 'rxjs';

export type WakeWordPhase = 'idle' | 'loading' | 'ready' | 'listening' | 'triggered' | 'error';

export interface WakeWordStatus {
  phase: WakeWordPhase;
  message: string;
}

export interface WakeWordEngineApi {
  readonly status$: Observable<WakeWordStatus>;
  readonly wakeWordDetected$: Observable<void>;
  initialize(): Promise<void>;
  start(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
}
