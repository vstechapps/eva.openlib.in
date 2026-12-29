export interface SpeechModelConfig {
  modelUrl: string;
  metadataUrl: string;
}

export interface SpeechRecognitionResult {
  label: string;
  confidence: number;
  scores: Readonly<Record<string, number>>;
}

export interface SpeechRecognitionOptions {
  probabilityThreshold?: number;
  suppressionTimeMillis?: number;
}

export interface SpeechRecognitionService {
  readonly isReady: boolean;
  readonly isRecognizing: boolean;
  loadModel(config: SpeechModelConfig): Promise<void>;
  warmUp(): Promise<void>;
  recognize(onResult: (result: SpeechRecognitionResult) => void, options?: SpeechRecognitionOptions): Promise<void>;
  stop(): Promise<void>;
}
