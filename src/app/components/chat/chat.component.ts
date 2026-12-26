import { Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild } from '@angular/core';
import { ChatMessage, VoicePrompt } from '../../models/dashboard.models';

@Component({
  selector: 'app-chat',
  standalone: true,
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.css',
})
export class ChatComponent implements OnChanges {
  @Input() greeting = '';
  @Input() isListening = false;
  @Input() isThinking = false;
  @Input() voiceNotice = '';
  @Input() messages: ChatMessage[] = [];
  @Input() prompts: VoicePrompt[] = [];
  @Output() voiceInputToggled = new EventEmitter<void>();
  @Output() conversationCleared = new EventEmitter<void>();

  @ViewChild('conversationLog') private conversationLog?: ElementRef<HTMLDivElement>;

  readonly waveformBars = Array.from({ length: 11 }, (_, index) => index);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['messages'] || changes['isThinking']) {
      requestAnimationFrame(() => {
        const conversation = this.conversationLog?.nativeElement;
        if (conversation) {
          conversation.scrollTop = conversation.scrollHeight;
        }
      });
    }
  }
}
