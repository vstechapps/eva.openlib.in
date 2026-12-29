# Wake Word Engine

## Overview

`WakeWordEngine` coordinates the EVA wake-word lifecycle. It loads the packaged model through `TFSpeechRecognitionService`, filters predictions, pauses capture on detection and emits an event so the existing chat speech activity can take over the microphone.

The engine is in `src/app/services/wake-word-engine.ts`. Its public types are in `src/app/models/wake-word.types.ts`.

## Interface

~~~typescript
type WakeWordPhase =
  | 'idle' | 'loading' | 'ready' | 'listening' | 'triggered' | 'error';

interface WakeWordStatus {
  phase: WakeWordPhase;
  message: string;
}

interface WakeWordEngineApi {
  readonly status$: Observable<WakeWordStatus>;
  readonly wakeWordDetected$: Observable<void>;
  initialize(): Promise<void>;
  start(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
}
~~~

## Lifecycle and defaults

- `initialize` selects a model folder from the browser device user agent, then loads and warms the model. Phones, Android devices and iPads use `assets/wake-word/mobile/`. Desktop devices use `assets/wake-word/`.
- The mobile folder must contain `model.json`, `metadata.json` and the weight shard named by the model JSON. Keep the exported shard filename unchanged. A starter note is in `public/assets/wake-word/mobile/README.md`.
- `start` and `resume` initialize as needed and start continuous recognition. Duplicate starts are ignored.
- The engine triggers on a `wake_word` score of at least 0.9. The streaming probability threshold is 0.75 and suppression is 2000 ms.
- On detection the engine stops TensorFlow capture before emitting `wakeWordDetected$`. The caller starts speech activity and calls `resume` when that activity ends.
- `pause` releases capture for manual speech input. `stop` releases capture and returns the engine to idle. The loaded model remains available for reuse.
- Status changes are available through `status$`. Initialization and start failures reject their promises and publish an error status.

## Chat integration

~~~typescript
const statusSubscription = engine.status$.subscribe(status => {
  console.log(status.phase, status.message);
});
const detectionSubscription = engine.wakeWordDetected$.subscribe(() => {
  startSpeechActivity();
});
await engine.start();

// Before manual speech input:
await engine.pause();
// After speech activity ends:
await engine.resume();

// On component destruction:
statusSubscription.unsubscribe();
detectionSubscription.unsubscribe();
await engine.stop();
~~~

The existing `ChatComponent` owns speech activity and resumes the engine on speech end or error. The engine does not train models. Export a compatible model with the training service and ensure its metadata contains `wake_word`.
