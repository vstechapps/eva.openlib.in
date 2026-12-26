import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { ChatMessage, MessageRole } from '../models/dashboard.models';
import { AssistantAction, AssistantPhase, AssistantStateSnapshot } from '../models/assistant.models';

const INITIAL_STATE: AssistantStateSnapshot = {
  phase: 'idle',
  messages: [],
  notice: '',
  pendingAction: null,
  activeSection: 'Home',
};

@Injectable({ providedIn: 'root' })
export class AssistantStateService {
  private readonly subject = new BehaviorSubject<AssistantStateSnapshot>(INITIAL_STATE);
  readonly state$ = this.subject.asObservable();

  get snapshot(): AssistantStateSnapshot {
    return this.subject.value;
  }

  setPhase(phase: AssistantPhase, notice = ''): void {
    this.update({ phase, notice });
  }

  setError(notice: string): void {
    this.update({ phase: 'error', notice, pendingAction: null });
  }

  setPendingAction(action: AssistantAction, notice: string): void {
    this.update({ phase: 'confirming', notice, pendingAction: action });
  }

  clearPendingAction(notice = ''): void {
    this.update({ pendingAction: null, notice });
  }

  appendMessage(role: MessageRole, content: string): void {
    const message: ChatMessage = {
      role,
      content,
      time: new Intl.DateTimeFormat(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date()),
    };
    this.update({ messages: [...this.snapshot.messages, message] });
  }

  clearConversation(): void {
    this.update({
      phase: 'idle',
      messages: [],
      notice: '',
      pendingAction: null,
    });
  }

  setActiveSection(activeSection: string): void {
    this.update({ activeSection });
  }

  private update(changes: Partial<AssistantStateSnapshot>): void {
    this.subject.next({ ...this.snapshot, ...changes });
  }
}
