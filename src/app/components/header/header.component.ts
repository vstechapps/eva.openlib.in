import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-header',
  standalone: true,
  templateUrl: './header.component.html',
  styleUrl: './header.component.css',
})
export class HeaderComponent {
  @Input() canUseSpeechSynthesis = false;
  @Input() voiceRepliesEnabled = true;
  @Output() openMenu = new EventEmitter<void>();
  @Output() voiceRepliesToggled = new EventEmitter<void>();
}
