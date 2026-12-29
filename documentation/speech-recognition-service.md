# TensorFlow Speech Recognition Service

## Overview

`TFSpeechRecognitionService` loads an exported TensorFlow Speech Commands model and streams microphone predictions. It returns generic labels and scores. Wake-word policy belongs to the engine.

The implementation is in `src/app/services/tensorflow/tf-speech-recognition.service.ts`. Public types are in `src/app/types/tensorflow/tf-speech-recognition.types.ts`.

## Interface

~~~typescript
interface SpeechModelConfig {
  modelUrl: string;
  metadataUrl: string;
}

interface SpeechRecognitionResult {
  label: string;
  confidence: number;
  scores: Readonly<Record<string, number>>;
}

interface SpeechRecognitionOptions {
  probabilityThreshold?: number;
  suppressionTimeMillis?: number;
}

interface SpeechRecognitionService {
  readonly isReady: boolean;
  readonly isRecognizing: boolean;
  loadModel(config: SpeechModelConfig): Promise<void>;
  warmUp(): Promise<void>;
  recognize(
    onResult: (result: SpeechRecognitionResult) => void,
    options?: SpeechRecognitionOptions
  ): Promise<void>;
  stop(): Promise<void>;
}
~~~

## Lifecycle

1. Call `loadModel` with URLs for the model and its metadata. TensorFlow loads the weights referenced by the model manifest.
2. Call `warmUp` if an explicit readiness step is useful. TensorFlow's `ensureModelLoaded` already warms the model during loading, so this step is idempotent.
3. Call `recognize` to start continuous microphone capture. Its promise resolves after listening starts. Results arrive through the callback.
4. Call `stop` to release capture. Calling it when already stopped is safe.

The service serializes lifecycle operations and reuses an already loaded model for the same URLs. Stop recognition before loading a different model. Loading and microphone errors reject the corresponding promise.

## Usage

~~~typescript
await recognitionService.loadModel({
  modelUrl: new URL('assets/wake-word/model.json', document.baseURI).toString(),
  metadataUrl: new URL('assets/wake-word/metadata.json', document.baseURI).toString(),
});
await recognitionService.warmUp();
await recognitionService.recognize(result => {
  console.log(result.label, result.confidence, result.scores);
}, { probabilityThreshold: 0.75, suppressionTimeMillis: 2000 });

// When the caller no longer needs the microphone:
await recognitionService.stop();
~~~

Inject the service in an Angular constructor. A single root instance owns one recognition stream. Microphone capture requires browser permission and a secure context or localhost. Use the training service to create a new model, then load its exported files for inference.
