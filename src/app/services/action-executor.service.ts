import { Injectable } from '@angular/core';
import type { ActionArgument, AssistantAction } from '../models/assistant.models';
import { AudioRecorderService } from './audio-recorder.service';
import { AssistantStateService } from './assistant-state.service';

interface ActionDefinition {
  validate(args: unknown): boolean;
  execute(args: Record<string, ActionArgument>): Promise<string>;
  requiresConfirmation?: boolean;
}

const ROUTE_TARGETS: Record<string, { label: string; section: string }> = {
  '/home': { label: 'Home', section: 'Home' },
  '/tasks': { label: 'Tasks', section: 'Tasks' },
  '/routines': { label: 'Routines', section: 'Routines' },
  '/goals': { label: 'Goals', section: 'Goals' },
  '/profile': { label: 'Profile', section: 'Profile' },
  '/conversation': { label: 'Conversations', section: 'Conversations' },
  '/settings': { label: 'Settings', section: 'Settings' },
};

@Injectable({ providedIn: 'root' })
export class ActionExecutorService {
  private readonly registry: Record<string, ActionDefinition>;

  constructor(
    private readonly recorder: AudioRecorderService,
    private readonly state: AssistantStateService,
  ) {
    this.registry = {
      navigate: {
        validate: (args) => isExactRecord(args, ['route']) &&
          typeof args['route'] === 'string' &&
          Object.prototype.hasOwnProperty.call(ROUTE_TARGETS, args['route']),
        execute: async (args) => {
          const route = args['route'];
          if (typeof route !== 'string' || !Object.prototype.hasOwnProperty.call(ROUTE_TARGETS, route)) {
            throw new Error('The requested route is not allowed.');
          }
          const destination = ROUTE_TARGETS[route];
          this.state.setActiveSection(destination.section);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return `Opened ${destination.label}.`;
        },
      },
      scroll: {
        validate: (args) => isExactRecord(args, ['direction']) &&
          typeof args['direction'] === 'string' &&
          ['up', 'down', 'top', 'bottom'].includes(args['direction']),
        execute: async (args) => {
          const direction = args['direction'];
          if (typeof direction !== 'string') {
            throw new Error('The requested scroll direction is invalid.');
          }
          const current = window.scrollY;
          const offset = Math.max(window.innerHeight * 0.8, 300);
          const top = direction === 'top'
            ? 0
            : direction === 'bottom'
              ? document.documentElement.scrollHeight
              : direction === 'up'
                ? Math.max(0, current - offset)
                : current + offset;
          window.scrollTo({ top, behavior: 'smooth' });
          return `Scrolled ${direction}.`;
        },
      },
      clear_chat: {
        validate: (args) => isExactRecord(args, []),
        requiresConfirmation: true,
        execute: async () => {
          this.state.clearConversation();
          return 'Conversation cleared.';
        },
      },
      stop_listening: {
        validate: (args) => isExactRecord(args, []),
        execute: async () => {
          await this.recorder.cancel();
          this.state.setPhase('idle');
          return 'Microphone capture stopped.';
        },
      },
    };
  }

  requiresConfirmation(action: AssistantAction): boolean {
    return this.definitionFor(action).requiresConfirmation === true;
  }

  async execute(action: AssistantAction, confirmed = false): Promise<string> {
    const definition = this.definitionFor(action);
    if (definition.requiresConfirmation && !confirmed) {
      throw new Error('This action requires confirmation before it can run.');
    }
    return definition.execute(action.args);
  }

  private definitionFor(action: AssistantAction): ActionDefinition {
    if (
      !action ||
      typeof action.action !== 'string' ||
      !Number.isFinite(action.confidence) ||
      action.confidence < 0 ||
      action.confidence > 1 ||
      (action.source !== 'pattern' && action.source !== 'llm')
    ) {
      throw new Error('The requested action is invalid.');
    }

    if (!Object.prototype.hasOwnProperty.call(this.registry, action.action)) {
      throw new Error(`Action "${action.action}" is not allowed.`);
    }
    const definition = this.registry[action.action];
    if (!definition.validate(action.args)) {
      throw new Error(`Arguments for "${action.action}" are invalid.`);
    }
    return definition;
  }
}

function isExactRecord(value: unknown, expectedKeys: string[]): value is Record<string, ActionArgument> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const keys = Object.keys(value);
  return keys.length === expectedKeys.length &&
    expectedKeys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}
