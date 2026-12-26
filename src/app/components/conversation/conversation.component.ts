import { Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild } from '@angular/core';
import type { AssistantAction } from '../../models/assistant.models';
import type { ChatMessage } from '../../models/dashboard.models';

@Component({
  selector: 'app-conversation',
  standalone: true,
  templateUrl: './conversation.component.html',
  styleUrl: './conversation.component.css',
})
export class ConversationComponent implements OnChanges {
  @Input() isThinking = false;
  @Input() messages: ChatMessage[] = [];
  @Input() pendingAction: AssistantAction | null = null;
  @Output() conversationCleared = new EventEmitter<void>();
  @Output() actionConfirmation = new EventEmitter<boolean>();

  @ViewChild('conversationLog') private conversationLog?: ElementRef<HTMLDivElement>;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['messages'] || changes['isThinking'] || changes['pendingAction']) {
      requestAnimationFrame(() => {
        const conversation = this.conversationLog?.nativeElement;
        if (conversation) {
          conversation.scrollTop = conversation.scrollHeight;
        }
      });
    }
  }
}
