export interface VoiceApi {
  readonly VOICE_EVENT: "VOICE";
  readonly EVENT_START: "START";
  readonly EVENT_END: "END";
  readonly EVENT_ERROR: "ERROR";
  init(): boolean;
  speak(text: string): void;
  stop(): void;
}