import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, throwError, timeout } from 'rxjs';
import { TranscriptionResult } from '../models/assistant.models';
import { WAV_HEADER_BYTES } from './wav-encoder';

const TRANSCRIPTION_ENDPOINT = '/api/voice/transcribe';
const TRANSCRIPTION_TIMEOUT_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class SpeechToTextService {
  constructor(private readonly http: HttpClient) {}

  transcribe(audio: Blob, language?: string): Observable<TranscriptionResult> {
    if (audio.type !== 'audio/wav' || audio.size <= WAV_HEADER_BYTES) {
      return throwError(() => new Error('The recording contains no audio to transcribe.'));
    }

    const form = new FormData();
    form.append('audio', audio, 'recording.wav');
    if (language) {
      form.append('language', language);
    }

    return this.http.post<unknown>(TRANSCRIPTION_ENDPOINT, form).pipe(
      timeout({ first: TRANSCRIPTION_TIMEOUT_MS }),
      map(parseTranscriptionResult),
    );
  }
}

function parseTranscriptionResult(value: unknown): TranscriptionResult {
  if (!isRecord(value) || typeof value['text'] !== 'string' || !value['text'].trim()) {
    throw new Error('The speech service returned an invalid transcription.');
  }

  const result: TranscriptionResult = { text: value['text'].trim() };
  if ('language' in value) {
    if (typeof value['language'] !== 'string') {
      throw new Error('The speech service returned an invalid language value.');
    }
    result.language = value['language'];
  }
  if ('confidence' in value) {
    const confidence = value['confidence'];
    if (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      throw new Error('The speech service returned an invalid confidence value.');
    }
    result.confidence = confidence;
  }
  if ('durationSeconds' in value) {
    const durationSeconds = value['durationSeconds'];
    if (typeof durationSeconds !== 'number' || !Number.isFinite(durationSeconds) || durationSeconds < 0) {
      throw new Error('The speech service returned an invalid duration value.');
    }
    result.durationSeconds = durationSeconds;
  }

  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
