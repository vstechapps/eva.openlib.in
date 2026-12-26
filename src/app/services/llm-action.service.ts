import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, throwError, timeout } from 'rxjs';
import {
  ActionResolution,
  AssistantAction,
  AssistantResolutionRequest,
  ASSISTANT_ACTION_CATALOG,
} from '../models/assistant.models';

const RESOLUTION_ENDPOINT = '/api/assistant/resolve-action';
const RESOLUTION_TIMEOUT_MS = 20_000;
const ACTION_CATALOG_VERSION = 1;

@Injectable({ providedIn: 'root' })
export class LlmActionService {
  constructor(private readonly http: HttpClient) {}

  resolveAction(request: AssistantResolutionRequest): Observable<ActionResolution> {
    const text = request.text.trim();
    if (!text || text.length > 2_000) {
      return throwError(() => new Error('The request must contain between 1 and 2,000 characters.'));
    }

    return this.http.post<unknown>(RESOLUTION_ENDPOINT, {
      schemaVersion: ACTION_CATALOG_VERSION,
      text,
      context: request.context,
      history: request.history.slice(-12),
      actions: ASSISTANT_ACTION_CATALOG,
    }).pipe(
      timeout({ first: RESOLUTION_TIMEOUT_MS }),
      map(parseActionResolution),
    );
  }
}

function parseActionResolution(value: unknown): ActionResolution {
  if (!isRecord(value) || typeof value['requiresConfirmation'] !== 'boolean') {
    throw new Error('The assistant service returned an invalid action resolution.');
  }

  const actionValue = value['action'];
  const action = actionValue === null ? null : parseAssistantAction(actionValue);
  const resolution: ActionResolution = {
    action,
    requiresConfirmation: value['requiresConfirmation'],
  };

  if ('userMessage' in value) {
    resolution.userMessage = boundedString(value['userMessage'], 'userMessage');
  }
  if ('reason' in value) {
    resolution.reason = boundedString(value['reason'], 'reason');
  }

  return resolution;
}

function parseAssistantAction(value: unknown): AssistantAction {
  if (
    !isRecord(value) ||
    typeof value['action'] !== 'string' ||
    !value['action'].trim() ||
    !isRecord(value['args']) ||
    typeof value['confidence'] !== 'number' ||
    !Number.isFinite(value['confidence']) ||
    value['confidence'] < 0 ||
    value['confidence'] > 1
  ) {
    throw new Error('The assistant service returned a malformed action.');
  }

  const args: AssistantAction['args'] = {};
  const entries = Object.entries(value['args']);
  if (entries.length > 16) {
    throw new Error('The assistant service returned too many action arguments.');
  }
  for (const [key, argument] of entries) {
    if (
      !key ||
      key.length > 64 ||
      !(typeof argument === 'string' || typeof argument === 'number' || typeof argument === 'boolean') ||
      (typeof argument === 'string' && argument.length > 500) ||
      (typeof argument === 'number' && !Number.isFinite(argument))
    ) {
      throw new Error('The assistant service returned an invalid action argument.');
    }
    args[key] = argument;
  }

  const action: AssistantAction = {
    action: value['action'].trim(),
    args,
    confidence: value['confidence'],
    source: 'llm',
  };
  if ('explanation' in value) {
    action.explanation = boundedString(value['explanation'], 'explanation');
  }
  return action;
}

function boundedString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.length > 1_000) {
    throw new Error(`The assistant service returned an invalid ${fieldName}.`);
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
