import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, ViewEncapsulation } from '@angular/core';
import { firstValueFrom, Subject, Subscription, takeUntil } from 'rxjs';
import { ChatComponent } from '../chat/chat.component';
import { ConversationComponent } from '../conversation/conversation.component';
import { FooterComponent } from '../footer/footer.component';
import { HeaderComponent } from '../header/header.component';
import { MenuComponent } from '../menu/menu.component';
import { OverviewComponent } from '../overview/overview.component';
import type { AssistantAction, AssistantStateSnapshot } from '../../models/assistant.models';
import type { ChatMessage, DashboardGoal, DashboardRoutine, DashboardTask } from '../../models/dashboard.models';
import { ActionExecutorService } from '../../services/action-executor.service';
import { AssistantStateService } from '../../services/assistant-state.service';
import { AudioRecorderService } from '../../services/audio-recorder.service';
import { CommandMatcherService } from '../../services/command-matcher.service';
import { LlmActionService } from '../../services/llm-action.service';
import { SpeechToTextService } from '../../services/speech-to-text.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    ChatComponent,
    ConversationComponent,
    FooterComponent,
    HeaderComponent,
    MenuComponent,
    OverviewComponent,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class HomeComponent implements OnDestroy {
  readonly tasks: DashboardTask[] = [
    { id: 1, title: 'Finish QUBA landing page design', category: 'Work', complete: false },
    { id: 2, title: 'Workout — Upper Body', category: 'Health', complete: false },
    { id: 3, title: 'Read 10 pages', category: 'Personal', complete: false },
  ];
  readonly routines: DashboardRoutine[] = [
    { id: 'focus', title: 'Morning Focus', detail: '6:00 AM – 8:00 AM' },
    { id: 'workout', title: 'Workout', detail: '45 min · Daily' },
  ];
  readonly goals: DashboardGoal[] = [
    { id: 'health', title: 'Build a consistent workout habit', detail: 'Health · Weekly target', progress: 65 },
    { id: 'learning', title: 'Finish a book this month', detail: 'Personal · Due this month', progress: 40 },
    { id: 'focus', title: 'Protect focused work time', detail: 'Work · Daily target', progress: 25 },
  ];

  mobileMenuOpen = false;
  voiceRepliesEnabled = true;

  private currentState: AssistantStateSnapshot;
  private readonly stateSubscription: Subscription;
  private readonly cancelRequests$ = new Subject<void>();
  private requestGeneration = 0;

  constructor(
    private readonly recorder: AudioRecorderService,
    private readonly speechToText: SpeechToTextService,
    private readonly commandMatcher: CommandMatcherService,
    private readonly llmAction: LlmActionService,
    private readonly actionExecutor: ActionExecutorService,
    private readonly assistantState: AssistantStateService,
  ) {
    this.currentState = this.assistantState.snapshot;
    this.stateSubscription = this.assistantState.state$.subscribe((state) => {
      this.currentState = state;
    });
  }

  get messages(): ChatMessage[] {
    return this.currentState.messages;
  }

  get activeSection(): string {
    return this.currentState.activeSection;
  }

  get isListening(): boolean {
    return this.currentState.phase === 'recording';
  }

  get isThinking(): boolean {
    return [
      'requestingPermission',
      'processing',
      'transcribing',
      'resolvingAction',
      'executing',
    ].includes(this.currentState.phase);
  }

  get voiceNotice(): string {
    return this.currentState.notice;
  }

  get pendingAction(): AssistantAction | null {
    return this.currentState.pendingAction;
  }

  get canUseSpeechSynthesis(): boolean {
    return 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  }

  async toggleVoiceInput(): Promise<void> {
    if (this.isThinking || this.pendingAction) {
      return;
    }
    if (this.isListening) {
      await this.finishRecording();
      return;
    }

    const generation = ++this.requestGeneration;
    this.assistantState.setPhase('requestingPermission');
    try {
      await this.recorder.start(() => {
        void this.finishRecording();
      });
      if (generation !== this.requestGeneration) {
        await this.recorder.cancel();
        return;
      }
      this.assistantState.setPhase('recording');
    } catch (error: unknown) {
      if (generation === this.requestGeneration) {
        this.assistantState.setError(this.errorMessage(error));
      }
    }
  }

  async startNewChat(): Promise<void> {
    this.requestGeneration += 1;
    this.cancelRequests$.next();
    if (this.recorder.isRecording) {
      try {
        await this.recorder.cancel();
      } catch (error: unknown) {
        this.assistantState.setError(this.errorMessage(error));
        return;
      }
    }
    this.assistantState.clearConversation();
    this.mobileMenuOpen = false;
    window.speechSynthesis?.cancel();
  }

  async handleActionConfirmation(confirmed: boolean): Promise<void> {
    const action = this.pendingAction;
    if (!action || this.currentState.phase !== 'confirming') {
      return;
    }
    if (!confirmed) {
      this.assistantState.clearPendingAction();
      this.assistantState.appendMessage('assistant', 'Action cancelled.');
      this.assistantState.setPhase('idle');
      return;
    }
    await this.executeAction(action, true);
  }

  toggleVoiceReplies(): void {
    this.voiceRepliesEnabled = !this.voiceRepliesEnabled;
    if (!this.voiceRepliesEnabled) {
      window.speechSynthesis?.cancel();
    }
  }

  setActiveSection(section: string): void {
    this.assistantState.setActiveSection(section);
    this.mobileMenuOpen = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  isOverviewSection(section: string): boolean {
    return ['Tasks', 'Routines', 'Goals', 'Profile'].includes(section);
  }

  ngOnDestroy(): void {
    this.requestGeneration += 1;
    this.cancelRequests$.next();
    this.cancelRequests$.complete();
    this.stateSubscription.unsubscribe();
    window.speechSynthesis?.cancel();
    if (this.recorder.isRecording) {
      void this.recorder.cancel().catch((error: unknown) => {
        console.error('Unable to release microphone resources:', error);
      });
    }
  }

  private async finishRecording(): Promise<void> {
    if (!this.recorder.isRecording || this.isThinking) {
      return;
    }

    const generation = ++this.requestGeneration;
    this.assistantState.setPhase('processing', 'Preparing recording…');
    try {
      const recording = await this.recorder.stop();
      if (generation !== this.requestGeneration) {
        return;
      }

      this.assistantState.setPhase('transcribing', 'Transcribing…');
      const result = await firstValueFrom(
        this.speechToText.transcribe(recording, navigator.language).pipe(takeUntil(this.cancelRequests$)),
      );
      if (generation !== this.requestGeneration) {
        return;
      }

      this.assistantState.appendMessage('user', result.text);
      if (result.confidence !== undefined && result.confidence < 0.55) {
        this.assistantState.setError('I could not hear that clearly. Please try again.');
        return;
      }
      await this.resolveRequest(result.text, generation);
    } catch (error: unknown) {
      if (generation === this.requestGeneration) {
        this.assistantState.setError(this.errorMessage(error));
      }
    }
  }

  private async resolveRequest(text: string, generation: number): Promise<void> {
    this.assistantState.setPhase('resolvingAction');
    let action = this.commandMatcher.match(text);
    let requiresConfirmation = false;

    if (!action) {
      const history = this.assistantState.snapshot.messages
        .slice(0, -1)
        .map(({ role, content }) => ({ role, content }));
      const resolution = await firstValueFrom(
        this.llmAction.resolveAction({
          text,
          context: 'EVA home dashboard',
          history,
        }).pipe(takeUntil(this.cancelRequests$)),
      );
      if (generation !== this.requestGeneration) {
        return;
      }
      if (!resolution.action) {
        this.assistantState.appendMessage(
          'assistant',
          resolution.userMessage ?? 'I could not match that request to a safe action.',
        );
        this.assistantState.setPhase('idle', resolution.reason ?? '');
        return;
      }
      action = resolution.action;
      requiresConfirmation = resolution.requiresConfirmation || action.confidence < 0.75;
    }

    requiresConfirmation ||= this.actionExecutor.requiresConfirmation(action);
    if (requiresConfirmation) {
      this.assistantState.setPendingAction(action, 'Confirm before I run this action.');
      return;
    }
    await this.executeAction(action);
  }

  private async executeAction(action: AssistantAction, confirmed = false): Promise<void> {
    this.assistantState.clearPendingAction();
    this.assistantState.setPhase('executing');
    try {
      const response = await this.actionExecutor.execute(action, confirmed);
      this.assistantState.appendMessage('assistant', response);
      this.assistantState.setPhase('success');
      this.mobileMenuOpen = false;
      this.speak(response);
    } catch (error: unknown) {
      const message = this.errorMessage(error);
      this.assistantState.appendMessage('assistant', `I couldn't complete that action: ${message}`);
      this.assistantState.setError(message);
    }
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'The assistant service could not be reached. Check the network and API configuration.';
      }
      return `The assistant service returned HTTP ${error.status}.`;
    }
    if (error instanceof DOMException) {
      if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
        return 'Microphone access was denied. Allow access in your browser and try again.';
      }
      if (error.name === 'NotFoundError') {
        return 'No microphone was found. Connect a microphone and try again.';
      }
    }
    return error instanceof Error ? error.message : 'The voice request failed unexpectedly.';
  }

  private speak(content: string): void {
    if (!this.voiceRepliesEnabled || !this.canUseSpeechSynthesis) {
      return;
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(content));
  }
}
