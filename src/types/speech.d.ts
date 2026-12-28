
export interface SpeechApi {
  init(): boolean;
  start(): void;
  stop(): void;
  readonly SPEECH_EVENT: "SPEECH";
  readonly EVENT_INPUT: "INPUT";
  readonly EVENT_END: "END";
  readonly EVENT_ERROR: "ERROR";
}