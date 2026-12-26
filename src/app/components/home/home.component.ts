import { Component, OnDestroy, ViewEncapsulation } from '@angular/core';
import { ChatComponent } from '../chat/chat.component';
import { FooterComponent } from '../footer/footer.component';
import { HeaderComponent } from '../header/header.component';
import { MenuComponent } from '../menu/menu.component';
import { OverviewComponent } from '../overview/overview.component';
import { ChatMessage, DashboardRoutine, DashboardTask, MessageRole } from '../../models/dashboard.models';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly length: number;
  readonly isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultEventLike extends Event {
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    ChatComponent,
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

  messages: ChatMessage[] = [];
  transcriptDraft = '';
  isListening = false;
  isThinking = false;
  mobileMenuOpen = false;
  voiceNotice = '';
  voiceRepliesEnabled = false;
  activeSection = 'Home';
  activeRoutineId: string | null = null;

  private recognition: SpeechRecognitionLike | null = null;
  private responseTimer: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  get canUseSpeechSynthesis(): boolean {
    return 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  }

  submitMessage(text: string): void {
    const content = text.trim();
    if (!content || this.isThinking || this.isDestroyed) {
      return;
    }

    this.transcriptDraft = '';
    this.stopListening();
    this.messages = [...this.messages, this.createMessage('user', content)];
    this.voiceNotice = '';
    this.mobileMenuOpen = false;
    this.isThinking = true;

    this.responseTimer = setTimeout(() => {
      const response = this.createLocalResponse(content);
      this.messages = [...this.messages, this.createMessage('assistant', response)];
      this.isThinking = false;
      this.responseTimer = null;
      this.speak(response);
    }, 450);
  }

  startNewChat(): void {
    this.transcriptDraft = '';
    this.stopListening();
    if (this.responseTimer !== null) {
      clearTimeout(this.responseTimer);
      this.responseTimer = null;
    }
    this.messages = [];
    this.isThinking = false;
    this.voiceNotice = '';
    this.mobileMenuOpen = false;
    window.speechSynthesis?.cancel();
  }

  toggleVoiceInput(): void {
    if (this.isListening) {
      this.stopListening();
      return;
    }

    if (!window.isSecureContext && window.location.hostname !== 'localhost') {
      this.voiceNotice = 'Voice input needs a secure connection. Open EVA over HTTPS and try again.';
      return;
    }

    const speechWindow = window as SpeechRecognitionWindow;
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      this.voiceNotice = 'Speech recognition is not available in this browser.';
      return;
    }

    const recognition = new Recognition();
    recognition.lang = navigator.language || 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    this.transcriptDraft = '';
    recognition.onresult = (event) => {
      let transcript = '';
      let hasFinalResult = false;
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        transcript += result[0].transcript;
        hasFinalResult ||= result.isFinal;
      }
      this.transcriptDraft = transcript.trim();
      if (hasFinalResult && this.transcriptDraft) {
        this.submitMessage(this.transcriptDraft);
      }
    };
    recognition.onerror = (event) => {
      this.voiceNotice = this.getVoiceErrorMessage(event.error);
      this.transcriptDraft = '';
    };
    recognition.onend = () => {
      this.isListening = false;
      this.recognition = null;
      if (this.transcriptDraft && !this.voiceNotice && !this.isDestroyed) {
        this.submitMessage(this.transcriptDraft);
      }
    };

    this.voiceNotice = 'Listening… speak naturally, then tap the microphone to stop.';
    this.isListening = true;
    this.recognition = recognition;
    try {
      recognition.start();
    } catch (error: unknown) {
      this.isListening = false;
      this.recognition = null;
      this.voiceNotice = error instanceof Error
        ? `Could not start voice input: ${error.message}`
        : 'Could not start voice input. Check microphone access and try again.';
    }
  }

  stopListening(): void {
    if (this.recognition) {
      this.recognition.stop();
      this.recognition = null;
    }
    this.isListening = false;
  }

  toggleVoiceReplies(): void {
    this.voiceRepliesEnabled = !this.voiceRepliesEnabled;
    if (!this.voiceRepliesEnabled) {
      window.speechSynthesis?.cancel();
    }
  }

  setActiveSection(section: string): void {
    this.activeSection = section;
    this.mobileMenuOpen = false;
  }

  toggleTask(task: DashboardTask): void {
    task.complete = !task.complete;
  }

  toggleRoutine(routineId: string): void {
    this.activeRoutineId = this.activeRoutineId === routineId ? null : routineId;
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    this.transcriptDraft = '';
    this.stopListening();
    if (this.responseTimer !== null) {
      clearTimeout(this.responseTimer);
    }
    window.speechSynthesis?.cancel();
  }

  private createMessage(role: MessageRole, content: string): ChatMessage {
    return {
      role,
      content,
      time: new Intl.DateTimeFormat(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date()),
    };
  }

  private createLocalResponse(prompt: string): string {
    const normalized = prompt.toLocaleLowerCase();

    if (normalized.includes('study angular')) {
      const existingTask = this.tasks.find((task) => task.title === 'Study Angular');
      if (existingTask) {
        return '“Study Angular” is already on today’s task list. You can check it off when you’re done.';
      }
      this.tasks.push({
        id: Date.now(),
        title: 'Study Angular',
        category: 'Personal',
        complete: false,
      });
      return 'Added “Study Angular” to your task list.';
    }
    if (normalized.includes('agenda')) {
      return 'Calendar access is not connected yet. You can manage tasks and routines here.';
    }
    if (normalized.includes('workout')) {
      return 'Here’s a balanced 30-minute option: 5 minutes to warm up, 3 rounds of squats, push-ups, and lunges, then a few minutes to cool down. Adjust it to what feels good for you.';
    }
    if (normalized.includes('plan my day')) {
      return 'Let’s keep it simple:\n\n1. Choose one thing that would make today feel meaningful.\n2. Give it a little protected time, with a short break afterward.\n3. End the day by noticing what you did get done — small wins count.';
    }
    if (normalized.includes('kind message') || normalized.includes('write') && normalized.includes('friend')) {
      return 'You could say:\n\n“Hey, I was thinking of you and wanted to say I’m grateful to have you in my life. No need to reply — just sending a little love your way.”\n\nMake it yours by adding a small detail only the two of you share.';
    }
    if (normalized.includes('reset') || normalized.includes('pause') || normalized.includes('busy day')) {
      return 'Try a 30-second reset: let your shoulders drop, breathe in gently for 4 counts, and breathe out for 6. Repeat three times. Then pick just one small next step.';
    }
    if (normalized.includes('what time') || normalized === 'time') {
      return `It’s ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date())} where you are.`;
    }
    if (normalized.includes('what can you do') || normalized === 'help') {
      return 'I can help with tasks, routines, a workout idea, or a mindful pause. This preview uses local sample replies.';
    }

    return 'I’m a local preview and don’t have a connected AI service yet.';
  }

  private getVoiceErrorMessage(error: string): string {
    switch (error) {
      case 'not-allowed':
      case 'service-not-allowed':
        return 'Microphone access was blocked. Allow it in your browser settings and try again.';
      case 'no-speech':
        return 'I didn’t catch any speech. Try again.';
      case 'audio-capture':
        return 'No microphone was found. Check your device and try again.';
      case 'network':
        return 'The browser speech service is unavailable. Try again shortly.';
      default:
        return 'Voice input stopped unexpectedly. Try again.';
    }
  }

  private speak(content: string): void {
    if (!this.voiceRepliesEnabled || !this.canUseSpeechSynthesis) {
      return;
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(content));
  }
}
