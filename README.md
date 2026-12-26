# EVA — Everyday Voice Assistant

EVA is a responsive, voice-first Angular assistant for GitHub Pages. There is no chat text-entry field: browser speech recognition submits a finished utterance to the conversation, which remains visible as a chat transcript. The preview also includes optional spoken replies and a few local sample responses.

## Development

```bash
npm install
npm start
```

Voice input requires HTTPS (or localhost) and a browser with the Web Speech API. A finished transcription is sent automatically; speech recognition is provided by the browser's speech service, so check its privacy terms before enabling microphone access.

## Angular components

The home screen is composed from standalone components with separate templates and styles: [Home](./src/app/components/home/home.component.ts) coordinates the page, while [Menu](./src/app/components/menu/menu.component.ts), [Header](./src/app/components/header/header.component.ts), [Chat](./src/app/components/chat/chat.component.ts), [Overview](./src/app/components/overview/overview.component.ts), and [Footer](./src/app/components/footer/footer.component.ts) each own their UI. The navigation's landing item is named **Home**.

## GitHub Pages

The site uses the custom domain `eva.openlib.in`, configured in [src/CNAME](./src/CNAME). Run `npm run build` to create the production build and prepare the root `docs/` folder for GitHub Pages. The build copies the CNAME file and adds an SPA fallback page. In the repository's Pages settings, select **Deploy from a branch**, the `main` branch, and `/docs`. Commit and push the generated `docs/` output to publish it.

`npm run deploy` performs the same local build and checks the Pages output. It does not commit or push changes.

## Assistant backend

This repository currently contains the frontend preview only. Open-ended AI answers, server-side speech-to-text, and action execution need a separately secured backend. Keep provider API keys on that server; do not add them to Angular code or environment files shipped to the browser.

## Styling

EVA follows the [Elevate Theme full reference](https://elevate.openlib.in/?page=full-reference): [src/index.html](./src/index.html) loads the official stylesheet, and the interface uses its `.side-nav`, `.nav`, `.card`, `.btn`, `.badge`, `.text-*`, and layout utility classes. The remaining component styles only define EVA's responsive layout and use Elevate theme variables.
