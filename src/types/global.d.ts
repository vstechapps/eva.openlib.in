import type { Loader, Sidenav } from './loader';
import type { FirebaseApi } from './firebase';
import type { MDX } from './mdx';
import type { SpeechApi } from './speech';
import type { VoiceApi } from './voice';

declare global {
  const Firebase: FirebaseApi;
  const Loader: Loader;
  const Speech: SpeechApi;
  const Voice: VoiceApi;
  const Sidenav: Sidenav;

  interface Window {
    Firebase: FirebaseApi;
    Loader: Loader;
    MDX: MDX;
    Speech: SpeechApi;
    Voice: VoiceApi;
    Sidenav: Sidenav;
    tf: typeof import('@tensorflow/tfjs');
    speechCommands: typeof import('@tensorflow-models/speech-commands');
  }
}
