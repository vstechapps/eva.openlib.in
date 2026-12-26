# EVA — Everyday Voice Assistant

EVA is a responsive, voice-first Angular assistant for GitHub Pages. There is no chat text-entry field: microphone recordings are transcribed through the voice API and shown in the conversation. Browser speech synthesis can optionally read replies aloud.

## Development

```bash
npm install
npm start
npm test
```

Voice input requires HTTPS (or localhost), microphone permission, and browser support for AudioWorklet. EVA captures mono 24-bit PCM WAV and sends it to the configured server endpoint after you stop recording.

## Angular components

The home screen is composed from standalone components with separate templates and styles: [Home](./src/app/components/home/home.component.ts) coordinates the page, while [Menu](./src/app/components/menu/menu.component.ts), [Header](./src/app/components/header/header.component.ts), [Chat](./src/app/components/chat/chat.component.ts), [Overview](./src/app/components/overview/overview.component.ts), and [Footer](./src/app/components/footer/footer.component.ts) each own their UI. The navigation's landing item is named **Home**.

## GitHub Pages

The site uses the custom domain `eva.openlib.in`, configured in [src/CNAME](./src/CNAME). Run `npm run build` to create the production build and prepare the root `docs/` folder for GitHub Pages. The build copies the CNAME file and adds an SPA fallback page. In the repository's Pages settings, select **Deploy from a branch**, the `main` branch, and `/docs`. Commit and push the generated `docs/` output to publish it.

`npm run deploy` builds the site, stages all repository changes, commits them, and pushes `main` to `origin`. Use `npm run build` for local validation.

## Assistant backend

The Angular services are client-side only; GitHub Pages does not provide the required API. Deploy a secured backend on the same origin or proxy these endpoints:

- `POST /api/voice/transcribe` accepts multipart WAV audio and returns `{ "text": "...", "confidence": 0.0 }`.
- `POST /api/assistant/resolve-action` accepts the utterance, recent conversation, and versioned action allowlist, then returns a structured action resolution.

The app captures audio in [AudioRecorderService](./src/app/services/audio-recorder.service.ts), transcribes it with [SpeechToTextService](./src/app/services/speech-to-text.service.ts), checks deterministic commands with [CommandMatcherService](./src/app/services/command-matcher.service.ts), and sends other requests to [LlmActionService](./src/app/services/llm-action.service.ts). [ActionExecutorService](./src/app/services/action-executor.service.ts) validates actions against its local allowlist; [AssistantStateService](./src/app/services/assistant-state.service.ts) owns conversation and execution state. Provider credentials must remain on the server—never add them to Angular code or browser-delivered environment files.

## Styling

EVA follows the [Elevate Theme full reference](https://elevate.openlib.in/?page=full-reference): [src/index.html](./src/index.html) loads the official stylesheet, and the interface uses its `.side-nav`, `.nav`, `.card`, `.btn`, `.badge`, `.text-*`, and layout utility classes. The remaining component styles only define EVA's responsive layout and use Elevate theme variables.
