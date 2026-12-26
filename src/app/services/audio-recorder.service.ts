import { Injectable } from '@angular/core';
import { encodePcm24Wav } from './wav-encoder';

const WORKLET_CHUNK_SIZE = 4096;
const MAX_RECORDING_SECONDS = 300;
const FLUSH_TIMEOUT_MS = 1500;

interface AudioWorkletMessage {
  type: 'chunk' | 'flushed' | 'limitReached';
  samples?: ArrayBuffer;
}

interface RecordingSession {
  stream: MediaStream;
  context: AudioContext;
  source: MediaStreamAudioSourceNode;
  processor: AudioWorkletNode;
  chunks: Float32Array[];
  resolveFlush: (() => void) | null;
  onDurationLimitReached: () => void;
}

@Injectable({ providedIn: 'root' })
export class AudioRecorderService {
  private session: RecordingSession | null = null;

  get isRecording(): boolean {
    return this.session !== null;
  }

  async start(onDurationLimitReached: () => void): Promise<void> {
    if (this.session) {
      throw new Error('A recording is already in progress.');
    }
    if (!window.isSecureContext) {
      throw new Error('Microphone access requires HTTPS or localhost.');
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('Microphone capture is not available in this browser.');
    }
    if (typeof AudioContext === 'undefined' || typeof AudioWorkletNode === 'undefined') {
      throw new Error('AudioWorklet recording is not supported in this browser.');
    }

    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let processor: AudioWorkletNode | null = null;
    let sourceConnected = false;
    let processorConnected = false;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      context = new AudioContext();
      if (!context.audioWorklet) {
        throw new Error('AudioWorklet recording is not supported in this browser.');
      }

      const workletUrl = new URL('audio-capture.worklet.js', document.baseURI);
      await context.audioWorklet.addModule(workletUrl.toString());

      source = context.createMediaStreamSource(stream);
      processor = new AudioWorkletNode(context, 'eva-audio-capture', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 1,
        channelCountMode: 'explicit',
        processorOptions: {
          chunkSize: WORKLET_CHUNK_SIZE,
          maxSamples: Math.round(context.sampleRate * MAX_RECORDING_SECONDS),
        },
      });

      const session: RecordingSession = {
        stream,
        context,
        source,
        processor,
        chunks: [],
        resolveFlush: null,
        onDurationLimitReached,
      };
      processor.port.onmessage = (event: MessageEvent<AudioWorkletMessage>) => {
        const message = event.data;
        if (message.type === 'chunk' && message.samples instanceof ArrayBuffer) {
          const samples = new Float32Array(message.samples);
          session.chunks.push(samples);
        } else if (message.type === 'flushed') {
          session.resolveFlush?.();
          session.resolveFlush = null;
        } else if (message.type === 'limitReached') {
          session.onDurationLimitReached();
        }
      };

      source.connect(processor);
      sourceConnected = true;
      processor.connect(context.destination);
      processorConnected = true;
      this.session = session;
      await context.resume();
    } catch (error: unknown) {
      this.session = null;
      try {
        await this.releaseResources(
          stream,
          context,
          source,
          processor,
          sourceConnected,
          processorConnected,
        );
      } catch (cleanupError: unknown) {
        throw new AggregateError(
          [error, cleanupError],
          `Recording startup failed (${this.errorMessage(error)}); cleanup also failed (${this.errorMessage(cleanupError)}).`,
        );
      }
      throw error;
    }
  }

  async stop(): Promise<Blob> {
    const session = this.session;
    if (!session) {
      throw new Error('There is no active recording to stop.');
    }

    try {
      await this.flush(session);
      const wav = encodePcm24Wav(session.chunks, session.context.sampleRate);
      return new Blob([wav], { type: 'audio/wav' });
    } finally {
      this.session = null;
      session.chunks.length = 0;
      await this.release(session);
    }
  }

  async cancel(): Promise<void> {
    const session = this.session;
    if (!session) {
      return;
    }

    this.session = null;
    session.chunks.length = 0;
    await this.release(session);
  }

  private flush(session: RecordingSession): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        session.resolveFlush = null;
        reject(new Error('Audio capture did not finish flushing in time.'));
      }, FLUSH_TIMEOUT_MS);

      session.resolveFlush = () => {
        window.clearTimeout(timeout);
        resolve();
      };

      try {
        session.processor.port.postMessage({ type: 'flush' });
      } catch (error: unknown) {
        window.clearTimeout(timeout);
        session.resolveFlush = null;
        reject(error);
      }
    });
  }

  private async release(session: RecordingSession): Promise<void> {
    await this.releaseResources(
      session.stream,
      session.context,
      session.source,
      session.processor,
      true,
      true,
    );
  }

  private async releaseResources(
    stream: MediaStream | null,
    context: AudioContext | null,
    source: MediaStreamAudioSourceNode | null,
    processor: AudioWorkletNode | null,
    sourceConnected: boolean,
    processorConnected: boolean,
  ): Promise<void> {
    const errors: string[] = [];

    if (processor) {
      try {
        processor.port.onmessage = null;
        processor.port.close();
      } catch (error: unknown) {
        errors.push(this.errorMessage(error));
      }
    }
    if (processor && processorConnected) {
      try {
        processor.disconnect();
      } catch (error: unknown) {
        errors.push(this.errorMessage(error));
      }
    }
    if (source && sourceConnected) {
      try {
        source.disconnect();
      } catch (error: unknown) {
        errors.push(this.errorMessage(error));
      }
    }
    for (const track of stream?.getTracks() ?? []) {
      try {
        track.stop();
      } catch (error: unknown) {
        errors.push(this.errorMessage(error));
      }
    }
    if (context && context.state !== 'closed') {
      try {
        await context.close();
      } catch (error: unknown) {
        errors.push(this.errorMessage(error));
      }
    }

    if (errors.length > 0) {
      throw new Error(`Could not fully release audio resources: ${errors.join('; ')}`);
    }
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
