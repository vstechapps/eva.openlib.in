# TensorFlow Speech Training Service

## Overview

`TFSpeechTrainingService` manages browser-based transfer learning using TensorFlow Speech Commands. It records labeled microphone samples, trains a model and downloads its files.

The Angular service lives in `src/app/services/tensorflow/tf-speech-training.service.ts`. Its public types are in `src/app/types/tensorflow/tf-speech-training.types.ts`.

## Interface

~~~typescript
interface SpeechTrainingConfig {
  modelName: string;
  minimumExamples: number;
  epochs: number;
  durationSec: number;
  requiredLabels?: readonly string[];
  targetLabel?: string;
}

interface SpeechTrainingStatus {
  phase: 'idle' | 'loading' | 'collecting' | 'training' | 'testing' |
         'trained' | 'error' | 'needs-training';
  message: string;
  counts: Readonly<Partial<Record<string, number>>>;
}

interface SpeechTestResult {
  expectedLabel: string;
  predictedLabel: string;
  confidence: number;
  expectedConfidence: number;
  matches: boolean;
}

interface SpeechTrainingService {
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
~~~

## Behavior

- `initialize` loads the base model and creates a transfer recognizer. Repeated initialization with the same configuration reuses it. The root service retains its configuration and samples across component navigation.
- `recordSample` records one sample for the given label. A successful recording invalidates the previous trained state. Recording and training cannot run concurrently.
- `trainModel` requires at least two labels with the configured minimum count. When `requiredLabels` is supplied, each listed label must meet that minimum.
- `exportModel` downloads the model JSON and weight files through TensorFlow, then downloads `metadata.json`. It requires successful training and passing held-out validation by default. Pass `{ allowUnvalidated: true }` to explicitly export a trained model whose validation has not passed.
- `canTrain` indicates that the transfer recognizer is initialized. Check counts and the current phase before enabling training controls.
- `updateSettings` changes the minimum sample count, epochs and recording duration without discarding existing samples. Settings apply to future operations.
- `testSample` captures fresh audio and evaluates overlapping model windows. With `targetLabel` configured, the window with the highest target score is used. It leaves the training dataset unchanged.
- Standard validation requires at least three tests per label and at least 90% matching tests in each label group. A match requires the expected label and the configured confidence (0% to 100%). The UI can explicitly export a trained model without passing validation. Retraining or recording a new training sample clears validation.
- Errors reject the operation promise. Loading, recording and training failures also update the status stream.

## Component usage

~~~typescript
const config: SpeechTrainingConfig = {
  modelName: 'speech-model',
  minimumExamples: 8,
  epochs: 25,
  durationSec: 1.5,
  requiredLabels: ['actual', 'negative', '_background_noise_'],
  targetLabel: 'actual',
};

const subscription = trainingService.status$.subscribe(status => {
  console.log(status.phase, status.counts);
});
await trainingService.initialize(config);
// Call these from separate user actions, once per sample.
await trainingService.recordSample('actual');
await trainingService.recordSample('negative');
await trainingService.recordSample('_background_noise_');
// Repeat until all labels have at least eight samples.
await trainingService.trainModel();
// Collect fresh tests for every label in separate user actions.
await trainingService.testSample('actual');
if (trainingService.canExportModel) await trainingService.exportModel();
subscription.unsubscribe();
~~~

Inject `TFSpeechTrainingService` in the component constructor. Unsubscribe from status when the component is destroyed. Microphone access requires browser permission and a secure context or localhost.

## Testing in the training panel

The training panel records three groups. **Actual word** contains the target phrase, **Negative word** contains other spoken words, and **Noise** contains ambient sound without speech. Record the configured minimum for each group before training.

For recording and testing, the shared capture service opens the microphone before a three-second countdown. No spectrogram frames are collected during the countdown. Speak or stay quiet when the green recording indicator appears. The progress bar estimates the configured audio duration.

After training, choose **Actual Word Test**, **Negative Word Test** or **Noise Test** for each fresh recording. Each result appears in the table. The default target is twelve samples and the default minimum match confidence is 90%. A green match requires the correct predicted label and confidence at or above the threshold. The displayed match rate is the number of matching test samples divided by all recorded test samples.

Change the sample target or confidence threshold in the panel as needed. Threshold changes recalculate the displayed match rate and export eligibility. Clear the table to start another session. New training samples or retraining clear previous test results. For a useful estimate, record all labels under varied conditions using examples not used for training. Three tests per group is a minimum gate and provides limited statistical confidence.

## Capture lifecycle

`TFSpeechCaptureService` prepares the microphone and audio context, invokes `onReady` for the countdown, then connects the audio source and invokes `onStart` as frame collection begins. Both training and testing use this path and the model's FFT dimensions. Abort signals release the microphone when capture is cancelled. The deployed recognition service remains separate.

## Deploying the exported model

Copy the downloaded model JSON, weight shard files and metadata into `public/assets/wake-word/`. Rename the model JSON to `model.json` and retain the shard filenames referenced in its manifest. The engine loads `model.json` and `metadata.json` from that folder. Reload the app after replacing the files.
