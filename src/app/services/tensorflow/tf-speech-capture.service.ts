import { Injectable } from '@angular/core';
import type { SpectrogramData } from '@tensorflow-models/speech-commands';

export interface SpeechCaptureHooks {
  signal?: AbortSignal;
  onReady?: () => Promise<void>;
  onStart?: () => void;
  onComplete?: () => void;
}

export interface SpeechCaptureConfig {
  sampleRateHz: number;
  fftSize: number;
  frameSize: number;
  durationSec: number;
  minimumFrames: number;
}

/** Captures the same browser FFT features used by Speech Commands' BROWSER_FFT model. */
@Injectable({ providedIn: 'root' })
export class TFSpeechCaptureService {
  async capture(config: SpeechCaptureConfig, hooks: SpeechCaptureHooks = {}): Promise<SpectrogramData> {
    const { signal } = hooks;
    const abortError = () => new DOMException('Audio capture cancelled.', 'AbortError');
    if (signal?.aborted) throw abortError();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access requires HTTPS or localhost.');
    const frameCount = Math.ceil(config.durationSec * config.sampleRateHz / config.fftSize);
    if (frameCount < config.minimumFrames || config.frameSize > config.fftSize) {
      throw new Error('The recording window must be at least as long as the model window.');
    }
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    let source: MediaStreamAudioSourceNode | undefined;
    let analyser: AnalyserNode | undefined;
    try {
      // A permission prompt can remain open indefinitely. Cancellation must release
      // the caller immediately and stop any stream granted after cancellation.
      stream = await new Promise<MediaStream>((resolve, reject) => {
        const onAbort = () => reject(abortError());
        signal?.addEventListener('abort', onAbort, { once: true });
        if (signal?.aborted) { onAbort(); return; }
        navigator.mediaDevices.getUserMedia({ audio: true, video: false }).then(
          granted => {
            signal?.removeEventListener('abort', onAbort);
            if (signal?.aborted) {
              granted.getTracks().forEach(track => track.stop());
              reject(abortError());
            } else {
              resolve(granted);
            }
          },
          error => {
            signal?.removeEventListener('abort', onAbort);
            reject(error);
          },
        );
      });
      if (signal?.aborted) throw abortError();
      context = new AudioContext({ sampleRate: config.sampleRateHz });
      if (context.sampleRate !== config.sampleRateHz) throw new Error('The audio device uses an unsupported sample rate.');
      if (context.state !== 'running') {
        let resumeTimeout: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            context.resume(),
            new Promise<never>((_, reject) => {
              resumeTimeout = setTimeout(() => reject(new Error('The microphone audio context could not start. Click the test or sample button to try again.')), 10000);
            }),
          ]);
        } finally {
          if (resumeTimeout) clearTimeout(resumeTimeout);
        }
      }
      source = context.createMediaStreamSource(stream);
      analyser = context.createAnalyser();
      analyser.fftSize = config.fftSize * 2;
      analyser.smoothingTimeConstant = 0;
      // The microphone is ready, but no spectrogram frames are read or retained during the countdown.
      await hooks.onReady?.();
      if (signal?.aborted) throw abortError();
      if (document.hidden) throw new Error('Keep this tab visible while recording.');
      source.connect(analyser);
      const activeAnalyser = analyser;
      const frames: Float32Array[] = [];
      const frequency = new Float32Array(config.fftSize);
      const frameMillis = config.fftSize / config.sampleRateHz * 1000;
      await new Promise<void>((resolve, reject) => {
        let lastTick = performance.now();
        const timeout = setTimeout(() => finish(new Error('Audio capture timed out.')), frameCount * frameMillis + 5000);
        const timer = setInterval(() => {
          const now = performance.now();
          // Browser timers can be delayed by normal rendering or TensorFlow work.
          // Reject real interruptions while tolerating short scheduling delays.
          if (document.hidden || (frames.length && now - lastTick > Math.max(500, frameMillis * 10))) {
            finish(new Error('Audio capture was interrupted. Keep the tab visible and retry the sample.'));
            return;
          }
          lastTick = now;
          activeAnalyser.getFloatFrequencyData(frequency);
          if (!Number.isFinite(frequency[0])) return;
          const frame = new Float32Array(config.frameSize);
          for (let i = 0; i < frame.length; i++) {
            frame[i] = Number.isFinite(frequency[i]) ? frequency[i] : activeAnalyser.minDecibels;
          }
          frames.push(frame);
          if (frames.length === frameCount) finish();
        }, frameMillis);
        const onAbort = () => finish(abortError());
        function finish(error?: Error): void {
          clearInterval(timer);
          clearTimeout(timeout);
          signal?.removeEventListener('abort', onAbort);
          if (error) reject(error); else resolve();
        }
        signal?.addEventListener('abort', onAbort, { once: true });
        if (signal?.aborted) { onAbort(); return; }
        hooks.onStart?.();
      });
      const data = new Float32Array(frames.length * config.frameSize);
      frames.forEach((frame, i) => data.set(frame, i * config.frameSize));
      return { data, frameSize: config.frameSize };
    } finally {
      source?.disconnect();
      analyser?.disconnect();
      stream?.getTracks().forEach(track => track.stop());
      if (context && context.state !== 'closed') await context.close();
    }
  }
}
