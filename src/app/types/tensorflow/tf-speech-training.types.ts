import type { Observable } from 'rxjs';
import type { SpeechCaptureHooks } from '../../services/tensorflow/tf-speech-capture.service';

export interface SpeechTrainingConfig {
  modelName: string;
  minimumExamples: number;
  epochs: number;
  durationSec: number;
  requiredLabels?: readonly string[];
  targetLabel?: string;
}

export interface SpeechTrainingStatus {
  phase: 'idle' | 'loading' | 'collecting' | 'training' | 'testing' | 'trained' | 'error' | 'needs-training';
  message: string;
  counts: Readonly<Partial<Record<string, number>>>;
}

export interface SpeechTestResult {
  expectedLabel: string;
  predictedLabel: string;
  confidence: number;
  expectedConfidence: number;
  matches: boolean;
}

export interface SpeechValidation {
  requiredPerLabel: number;
  confidenceThreshold: number;
  minimumAccuracy: number;
  counts: Readonly<Partial<Record<string, number>>>;
  accuracyByLabel: Readonly<Partial<Record<string, number>>>;
  passed: boolean;
}

export interface SpeechModelExportOptions {
  /** Explicitly allow export when validation has not passed. */
  allowUnvalidated?: boolean;
}

export type SpeechTrainingSettings = Pick<SpeechTrainingConfig, 'minimumExamples' | 'epochs' | 'durationSec'>;

export interface SpeechTrainingService {
  readonly status$: Observable<SpeechTrainingStatus>;
  readonly canTrain: boolean;
  readonly canExportModel: boolean;
  readonly canTest: boolean;
  readonly currentConfig: SpeechTrainingConfig | undefined;
  readonly validation: SpeechValidation;
  readonly testResults: readonly SpeechTestResult[];
  initialize(config: SpeechTrainingConfig): Promise<void>;
  updateSettings(settings: SpeechTrainingSettings): void;
  setValidationConfidence(value: number): void;
  recordSample(label: string, hooks?: SpeechCaptureHooks): Promise<void>;
  trainModel(): Promise<void>;
  testSample(expectedLabel: string, hooks?: SpeechCaptureHooks): Promise<SpeechTestResult>;
  clearTests(): void;
  exportModel(options?: SpeechModelExportOptions): Promise<void>;
}
