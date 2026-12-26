import { Injectable } from '@angular/core';
import { AssistantAction } from '../models/assistant.models';

const NAVIGATION_ROUTES: Record<string, string> = {
  home: '/home',
  conversation: '/conversation',
  conversations: '/conversation',
  tasks: '/tasks',
  routines: '/routines',
  goals: '/goals',
  profile: '/profile',
  settings: '/settings',
};

@Injectable({ providedIn: 'root' })
export class CommandMatcherService {
  match(text: string): AssistantAction | null {
    const normalized = this.normalize(text);
    const exactCommands = new Map<string, AssistantAction>([
      ['open settings', this.action('navigate', { route: '/settings' }, 'Opened settings.')],
      ['go back', this.action('navigate', { route: '/home' }, 'Returned to Home.')],
      ['stop listening', this.action('stop_listening', {}, 'Stopped microphone capture.')],
      ['clear chat', this.action('clear_chat', {}, 'Clear the current conversation.')],
      ['next page', this.action('scroll', { direction: 'down' }, 'Moved down the page.')],
    ]);

    const exactMatch = exactCommands.get(normalized);
    if (exactMatch) {
      return exactMatch;
    }

    const navigationMatch = normalized.match(/^(?:open|go to|show) (home|conversations?|tasks|routines|goals|profile|settings)$/);
    if (navigationMatch) {
      const route = NAVIGATION_ROUTES[navigationMatch[1]];
      return this.action('navigate', { route }, `Opened ${navigationMatch[1]}.`);
    }

    const scrollMatch = normalized.match(/^(?:scroll|move) (up|down|top|bottom)$/);
    if (scrollMatch) {
      return this.action('scroll', { direction: scrollMatch[1] }, `Scrolled ${scrollMatch[1]}.`);
    }

    return null;
  }

  normalize(text: string): string {
    return text
      .toLowerCase()
      .normalize('NFKC')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private action(
    action: string,
    args: Record<string, string>,
    explanation: string,
  ): AssistantAction {
    return {
      action,
      args,
      confidence: 1,
      source: 'pattern',
      explanation,
    };
  }
}
