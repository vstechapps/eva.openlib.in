# EVA — Everyday Voice Assistant

EVA is a voice-first Angular application with a microphone interface, wake-word detection, spoken responses and a speech-model training workspace. It is built as a static site and can be hosted on GitHub Pages.

## Technical overview

- **Angular 20 and TypeScript** provide standalone components, dependency injection and routing.
- **RxJS** carries service status and application events to components.
- **TensorFlow.js Speech Commands** runs wake-word inference and transfer learning in the browser.
- **Web Audio and microphone APIs** capture audio for training and testing. Browser speech and voice scripts provide speech activity and spoken output.
- **Elevate** supplies shared styles and layout utilities. Component styles handle application-specific layout.

## Architecture

~~~text
Home / Chat
  ├─ WakeWordEngine → TFSpeechRecognitionService → packaged model
  ├─ Speech activity → action matching and execution
  └─ MobileWakeLockService → screen wake lock

Training route
  └─ TFSpeechTrainingService → TensorFlow transfer model
       └─ TFSpeechCaptureService → microphone / Web Audio
~~~

The chat starts the wake-word engine and pauses it while speech activity uses the microphone. The engine loads the packaged model, applies its own confidence threshold and emits a detection event. The training workspace maintains its own samples and test results independently of the engine.

## Project layout

| Location | Purpose |
| --- | --- |
| [src/app/components](./src/app/components) | Standalone UI components, including chat, navigation, timer and training |
| [src/app/app.routes.ts](./src/app/app.routes.ts) | Home and `/training` routes |
| [src/app/services](./src/app/services) | Wake-word lifecycle, screen wake lock, actions and event handling |
| [src/app/services/tensorflow](./src/app/services/tensorflow) | Speech capture, training and recognition services |
| [src/app/types/tensorflow](./src/app/types/tensorflow) | TensorFlow service interfaces and result types |
| [public/assets/wake-word](./public/assets/wake-word) | Model JSON, weights and metadata loaded by the engine |
| [documentation](./documentation) | Service interfaces, lifecycle details and usage examples |
| [scripts/tests](./scripts/tests) | Node-based tests |

## Local setup

Install a Node.js version supported by Angular 20, then run

~~~bash
npm install
npm start
~~~

Open `http://localhost:4200/` for the assistant or `http://localhost:4200/training` for model training. Microphone access requires localhost or HTTPS and browser permission. Screen wake lock availability depends on the browser and visibility of the page.

## Training and deployment of a speech model

1. Open **Training** and record samples for Actual Word, Negative Word and Noise.
2. Train the model, then record fresh tests for each group. Wait for the recording indicator before speaking.
3. Review predictions and match confidence. The UI threshold controls test results. The engine uses its own threshold at runtime.
4. Export the model files after validation passes or explicitly acknowledge the warning to export with the current results.
5. Place the exported files in `public/assets/wake-word/`. Name the model JSON `model.json` and the metadata `metadata.json`. Keep the weight filename referenced by the model JSON unchanged.

See [Speech training](./documentation/speech-training-service.md), [Speech recognition](./documentation/speech-recognition-service.md) and [Wake-word engine](./documentation/wake-word-engine.md) for interfaces and examples.

## Build and test

~~~bash
npm test
node --test scripts/tests/speech-services.test.cjs
npm run build
~~~

The speech-service tests can run independently. The full test command also includes legacy tests that currently reference missing service files, so those tests may fail until their references are updated.

The build creates the production bundle and prepares `docs/` for GitHub Pages. The preparation step replaces the existing `docs/` directory with the generated site and creates the SPA fallback page. The custom domain is configured in [src/CNAME](./src/CNAME).

For GitHub Pages, select the repository branch and `/docs` folder in Pages settings, then commit and push the generated output. The `npm run deploy` script builds, stages all repository changes, commits and pushes to `origin/main`; review the working tree before using it.
