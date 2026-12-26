import { Component, OnDestroy, ViewEncapsulation } from '@angular/core';
import { ChatComponent } from './components/chat/chat.component';
import { FooterComponent } from './components/footer/footer.component';
import { HeaderComponent } from './components/header/header.component';
import { MenuComponent } from './components/menu/menu.component';
import { OverviewComponent } from './components/overview/overview.component';
import { ChatMessage, DashboardRoutine, DashboardTask, MessageRole, VoicePrompt } from './models/dashboard.models';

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
  readonly prompts: VoicePrompt[] = [
    {
      icon: '✳',
      title: 'Plan my workout',
      prompt: 'Plan a simple workout for me.',
    },
    {
      icon: '+',
      title: 'Add a task to study Angular',
      prompt: 'Add a task to study Angular.',
    },
    {
      icon: '▦',
      title: 'Show today’s agenda',
      prompt: 'Show today’s agenda.',
    },
  ];

  readonly tasks: DashboardTask[] = [
    { id: 1, title: 'Finish QUBA landing page design', category: 'Work', complete: false },
    { id: 2, title: 'Workout — Upper Body', category: 'Health', complete: false },
    { id: 3, title: 'Read 10 pages', category: 'Personal', complete: false },
  ];
  readonly routines: DashboardRoutine[] = [
    { id: 'focus', title: 'Morning Focus', detail: '6:00 AM – 8:00 AM', icon: '✳' },
    { id: 'workout', title: 'Workout', detail: '45 min · Daily', icon: '↗' },
  ];

  messages: ChatMessage[] = [];
  transcriptDraft = '';
  isListening = false;
  isThinking = false;
  mobileMenuOpen = false;
  voiceNotice = '';
  voiceRepliesEnabled = false;
  searchQuery = '';
  activeSection = 'Home';
  activeRoutineId: string | null = null;

  private recognition: SpeechRecognitionLike | null = null;
  private responseTimer: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  get canUseSpeechSynthesis(): boolean {
    return 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  }

  get greeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) {
      return 'Good morning';
    }
    if (hour < 18) {
      return 'Good afternoon';
    }
    return 'Good evening';
  }

  get todayLabel(): string {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(new Date());
  }

  get filteredTasks(): DashboardTask[] {
    const query = this.searchQuery.trim().toLocaleLowerCase();
    if (!query) {
      return this.tasks;
    }
    return this.tasks.filter((task) =>
      `${task.title} ${task.category}`.toLocaleLowerCase().includes(query),
    );
  }

  get recentMessages(): ChatMessage[] {
    return this.messages.slice(-3).reverse();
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
      this.voiceNotice = 'Voice input is not available in this browser. You can still type a message.';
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
      return 'Added “Study Angular” to today’s preview task list. You can check it off below.';
    }
    if (normalized.includes('agenda')) {
      return 'Here’s the sample agenda for today: Morning Workout at 9:00, Team Sync at 11:00, and a Lunch Break at 1:00. The schedule on your dashboard is a preview.';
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
      return 'I can help you plan a gentle day, find the words for a kind message, or take a quick mindful pause. Try one of the prompts on the welcome screen. This preview uses a few thoughtful on-device replies rather than a connected AI service.';
    }

    return 'Thanks for sharing that with me. This EVA preview can answer a few everyday prompts locally, but it isn’t connected to an AI service yet. Connect a secure server-side assistant endpoint to enable open-ended conversations — never put provider keys in the browser.';
  }

  private getVoiceErrorMessage(error: string): string {
    switch (error) {
      case 'not-allowed':
      case 'service-not-allowed':
        return 'Microphone access was blocked. Allow it in your browser settings, or type your message instead.';
      case 'no-speech':
        return 'I didn’t catch any speech. Try again or type your message.';
      case 'audio-capture':
        return 'No microphone was found. Check your device, or type your message instead.';
      case 'network':
        return 'The browser speech service is unavailable right now. Try again or type your message.';
      default:
        return 'Voice input stopped unexpectedly. Try again or type your message.';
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
