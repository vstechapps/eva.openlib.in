interface SpeechRecognition {
  continuous?: boolean;
  interimResults?: boolean;
  lang?: string;
  start(): void;
  stop(): void;
  onresult: ((event: any) => void) | null;
  onend?: (() => void) | null;
}

