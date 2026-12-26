import { Component, EventEmitter, Input, Output } from '@angular/core';
import type { AssistantAction } from '../../models/assistant.models';

@Component({
  selector: 'app-chat',
  standalone: true,
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.css',
})
export class ChatComponent {
  @Input() isListening = false;
  @Input() isThinking = false;
  @Input() voiceNotice = '';
  @Input() pendingAction: AssistantAction | null = null;
  @Output() voiceInputToggled = new EventEmitter<void>();

  readonly waveformBars = Array.from({ length: 13 }, (_, index) => index);
}
