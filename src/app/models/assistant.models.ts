import type { ChatMessage } from './dashboard.models';

export type AssistantPhase =
  | 'idle'
  | 'requestingPermission'
  | 'recording'
  | 'processing'
  | 'transcribing'
  | 'resolvingAction'
  | 'confirming'
  | 'executing'
  | 'success'
  | 'error';

export type ActionArgument = string | number | boolean;

export interface AssistantAction {
  action: string;
  args: Record<string, ActionArgument>;
  confidence: number;
  source: 'pattern' | 'llm';
  explanation?: string;
}

export interface ActionResolution {
  action: AssistantAction | null;
  requiresConfirmation: boolean;
  userMessage?: string;
  reason?: string;
}

export interface TranscriptionResult {
  text: string;
  language?: string;
  confidence?: number;
  durationSeconds?: number;
}

export interface AssistantResolutionRequest {
  text: string;
  context: string;
  history: Array<Pick<ChatMessage, 'role' | 'content'>>;
}

export interface AssistantActionCatalogEntry {
  name: string;
  description: string;
  args: Record<string, {
    type: 'string';
    allowedValues?: readonly string[];
  }>;
  requiresConfirmation?: boolean;
}

export const ASSISTANT_ACTION_CATALOG = [
  {
    name: 'navigate',
    description: 'Scroll to an application section.',
    args: {
      route: {
        type: 'string',
        allowedValues: [
          '/home',
          '/tasks',
          '/routines',
          '/goals',
          '/profile',
          '/conversation',
          '/settings',
        ],
      },
    },
  },
  {
    name: 'scroll',
    description: 'Scroll the current page.',
    args: {
      direction: {
        type: 'string',
        allowedValues: ['up', 'down', 'top', 'bottom'],
      },
    },
  },
  {
    name: 'clear_chat',
    description: 'Clear the current conversation.',
    args: {},
    requiresConfirmation: true,
  },
  {
    name: 'stop_listening',
    description: 'Stop microphone capture.',
    args: {},
  },
] as const satisfies readonly AssistantActionCatalogEntry[];

export interface AssistantStateSnapshot {
  phase: AssistantPhase;
  messages: ChatMessage[];
  notice: string;
  pendingAction: AssistantAction | null;
  activeSection: string;
}
