declare global {
  interface Window {
    tf: typeof import('@tensorflow/tfjs');
    speechCommands: typeof import('@tensorflow-models/speech-commands');
  }
}

export {};
