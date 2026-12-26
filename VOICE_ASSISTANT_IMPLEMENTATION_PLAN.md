# Voice-Assistant Chatbot Implementation Plan

## Purpose

Implement a browser-based voice assistant that:

1. Records microphone audio.
2. Converts the recording to text with a speech-to-text API.
3. Matches obvious commands locally.
4. Sends ambiguous requests to an LLM with an allowlisted action catalog.
5. Validates the returned action.
6. Executes the action as client-side code.
7. Reports the result and optionally speaks a response.

The implementation should not expose API keys or permit the LLM to run arbitrary JavaScript.

## Recommended Architecture

```text
Microphone
  -> getUserMedia
  -> AudioContext / AudioWorklet
  -> Mono sample chunks
  -> 24-bit PCM WAV Blob
  -> Speech-to-text API
  -> Pattern matcher
  -> LLM action resolver
  -> Strict action schema validation
  -> Client action registry
  -> UI/API result
```

Use separate services:

- `AudioRecorderService`: capture, stop, encode, and revoke recordings.
- `SpeechToTextService`: upload or stream the recording to a provider.
- `CommandMatcherService`: handle deterministic commands.
- `LlmActionService`: resolve unknown requests into structured actions.
- `ActionExecutorService`: dispatch validated actions to allowlisted functions.
- `AssistantStateService`: hold conversation and execution state.

## Recording API

### Browser Constraints

Request the microphone without browser-level processing:

```ts
const stream = await navigator.mediaDevices.getUserMedia({
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  },
});
```

These are requests. Mobile browsers and operating systems may ignore or partially implement them.

The page must use HTTPS or localhost. The feature should also check:

- `navigator.mediaDevices?.getUserMedia`
- `window.isSecureContext`
- `AudioContext`
- `AudioWorkletNode`
- Microphone permission and availability

### Capture Path

Use one persistent `MediaStream` and `AudioContext` during a recording session:

1. Create the microphone stream.
2. Create an `AudioContext`.
3. Load an `AudioWorkletProcessor`.
4. Connect `MediaStreamSource` to the processor.
5. Copy mono Float32 sample chunks into an application buffer.
6. Flush the processor when recording stops.
7. Stop microphone tracks and close/release the capture context when finished.

The capture processor should use a 4096-sample chunk and return only its active samples. Its worklet output should remain silent.

### Recording Format

The implementation currently used by AudioLoop writes a **24-bit signed PCM WAV**:

| Property | Value |
|---|---|
| Container | RIFF/WAVE |
| Encoding | PCM, format tag `1` |
| Channels | 1, mono |
| Bits per sample | 24 |
| Sample format | Signed little-endian integers |
| Sample rate | `AudioContext.sampleRate` |
| Byte rate | `sampleRate * 3` |
| Block align | `3` |
| Chunk size | `36 + dataSize` |
| Blob MIME type | `audio/wav` |

Each Float32 Web Audio sample should be:

1. Bounded to `[-1, 1]`.
2. Converted to a signed 24-bit integer.
3. Written as three little-endian bytes.

For a 5-minute mono recording:

- 44.1 kHz produces approximately 40 MB.
- 48 kHz produces approximately 43 MB.

Memory is higher while recording because Float32 samples and the WAV Blob can coexist temporarily. Clear or revoke recordings after STT when they are no longer needed.

### WAV Header

```text
0  - 3   RIFF
4  - 7   36 + dataSize
8  - 11  WAVE
12 - 15  fmt 
16 - 19  16
20 - 21  1
22 - 23  1
24 - 27  sampleRate
28 - 31  sampleRate * 3
32 - 33  3
34 - 35  24
36 - 39  data
40 - 43  dataSize
44 - end 24-bit little-endian PCM samples
```

Create the Blob with:

```ts
const recording = new Blob([wavBuffer], { type: 'audio/wav' });
```

Do not keep blob object URLs after use. Revoke them with `URL.revokeObjectURL(audioUrl)`.

## Speech-to-Text Flow

Submit the WAV Blob to a server-side STT endpoint rather than calling a provider directly from browser code.

```text
POST /api/voice/transcribe
Content-Type: multipart/form-data

audio: <24-bit mono WAV>
language: <optional>
```

Recommended server response:

```ts
interface TranscriptionResult {
  text: string;
  language?: string;
  confidence?: number;
  durationSeconds?: number;
}
```

Treat STT errors and low-confidence transcriptions as normal cases. Ask for confirmation or retry instead of guessing.

If a provider only accepts PCM or encoded formats, the server can decode or re-encode the WAV. Avoid adding provider credentials or a direct provider SDK request to the browser.

## Pattern Matching

Resolve deterministic commands before invoking the LLM.

Examples:

- "Open settings"
- "Go back"
- "Stop listening"
- "Clear chat"
- "Next page"
- "Scroll down"
- "Search for pizza"

Normalize input first:

```ts
text
  .toLowerCase()
  .normalize('NFKC')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();
```

Recommended matcher precedence:

1. Exact normalized command.
2. High-confidence phrase plus required parameter.
3. Regex rules for parameter extraction.
4. LLM fallback.

Pattern matches should return the same action contract as the LLM:

```ts
interface AssistantAction {
  action: string;
  args: Record<string, string | number | boolean>;
  confidence: number;
  source: 'pattern' | 'llm';
  explanation?: string;
}
```

## LLM Contract

Send the LLM:

- The transcription.
- The current screen or feature context.
- Conversation history if required.
- A versioned allowlist of actions and parameter schemas.
- A JSON-only instruction.
- The last confirmed user intent, if appropriate.

Example action list:

```ts
const actions = [
  {
    name: 'navigate',
    description: 'Navigate to an application route.',
    args: {
      route: {
        type: 'string',
        allowedValues: ['/chat', '/history', '/settings'],
      },
    },
  },
  {
    name: 'search',
    description: 'Search the current view.',
    args: {
      query: { type: 'string' },
    },
  },
  {
    name: 'scroll',
    description: 'Scroll the page.',
    args: {
      direction: {
        type: 'string',
        allowedValues: ['up', 'down', 'top', 'bottom'],
      },
    },
  },
];
```

Require the provider to return structured JSON or a tool call. The server should validate it again, and the client should validate it again before execution.

Server response:

```ts
interface ActionResolution {
  action: AssistantAction | null;
  requiresConfirmation: boolean;
  userMessage?: string;
  reason?: string;
}
```

If no action is safe or unambiguous, return `null` instead of inventing an action.

## Action Execution

Never execute code generated by an LLM. The LLM should choose an action name and arguments only.

Implement an allowlisted registry:

```ts
interface ActionDefinition {
  validate(args: unknown): boolean;
  execute(args: Record<string, string | number | boolean>): Promise<void>;
  requiresConfirmation?: boolean;
}

const actionRegistry: Record<string, ActionDefinition> = {
  navigate: {
    validate(args) {
      return typeof args.route === 'string';
    },
    async execute(args) {
      // Call the router after server and client validation.
    },
  },
};
```

Require explicit confirmation for actions that:

- Delete data.
- Send messages or emails.
- Make purchases or payments.
- Change account settings.
- Export or share data.
- Execute a non-reversible operation.

## Security

- Keep STT and LLM API keys on the server.
- Do not put secrets in Angular environment variables.
- Send a session identifier and enforce authentication/authorization.
- Validate route, action name, and argument values.
- Reject unknown actions, invalid routes, and oversized arguments.
- Limit request size and audio duration.
- Rate-limit STT and LLM calls.
- Do not send microphone audio before confirmation if the product requires it.
- Encrypt and delete temporary server audio unless persistence is explicitly required.
- Sanitize rendered text and avoid direct `innerHTML`.

## Recording Lifecycle

For each recording:

1. Set state to `requesting`.
2. Request microphone permission.
3. Start a session timer.
4. Set state to `recording`.
5. Collect chunks.
6. Stop and flush remaining samples.
7. Build the WAV Blob.
8. Create a temporary object URL only if playback preview is needed.
9. Send the Blob to STT.
10. Revoke the object URL and clear chunks.
11. Set state to `idle`.

Every cleanup path must stop microphone tracks and disconnect AudioNodes.

## UI States

Use explicit states:

- `idle`
- `requestingPermission`
- `recording`
- `processing`
- `transcribing`
- `resolvingAction`
- `confirming`
- `executing`
- `success`
- `error`

Prevent duplicate submissions and disable stop actions during non-recording states.

## Implementation Phases

### Phase 1: Recording Base

- Extract the existing capture logic into `AudioRecorderService`.
- Add recorder unit tests for 24-bit WAV headers and sample counts.
- Add permission, no-microphone, and secure-context error handling.
- Add stop/flush/cleanup behavior.

### Phase 2: Speech-to-Text

- Add a server STT endpoint.
- Send a 24-bit WAV Blob.
- Return normalized transcription and confidence.
- Add retry and low-confidence handling.

### Phase 3: Local Commands

- Define the initial action registry.
- Add exact and regex pattern matching.
- Add tests for ambiguous, unknown, and parameterized commands.
- Ensure pattern matches use the same validation path as LLM matches.

### Phase 4: LLM Resolution

- Add server endpoint for action resolution.
- Pass a versioned allowlist and conversation context.
- Require structured JSON/tool calls.
- Validate and sanitize the response.

### Phase 5: Safe Execution

- Implement the action registry.
- Add confirmation for destructive or external actions.
- Centralize navigation and UI actions.
- Add result, error, and audit state.

### Phase 6: Voice Output

- Use the browser Speech Synthesis API only after testing on target devices.
- Prefer text-only responses for predictable accessibility.
- Allow the user to disable voice playback.

### Phase 7: Hardening

- Add timeout, cancellation, and retry behavior.
- Add recording-duration limits.
- Add telemetry without recording audio or transcriptions unnecessarily.
- Test Chrome, Edge, Android Chrome, Safari, and low-memory devices.

## Suggested API Endpoints

```text
POST /api/voice/transcribe
POST /api/assistant/resolve-action
POST /api/assistant/execute
GET  /api/assistant/actions
```

The `/execute` endpoint is suitable only for operations that require server-side authorization or auditing. Pure client operations should execute locally after confirmation.

## Tests

Minimum coverage:

- WAV header fields.
- WAV sample count and byte size.
- Microphone permission denied.
- Secure-context failure.
- Stop-before-first-worklet chunk.
- Flush timeout.
- Session cancellation.
- STT timeout and invalid response.
- Pattern precedence.
- Unknown action rejection.
- Invalid route rejection.
- Confirmation required for destructive actions.
- Object URL and AudioNode cleanup.
