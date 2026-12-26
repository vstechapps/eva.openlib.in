import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-footer',
  standalone: true,
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.css',
})
export class FooterComponent {
  @Input() canUseSpeechSynthesis = false;
  @Input() voiceRepliesEnabled = false;
  @Output() voiceRepliesToggled = new EventEmitter<void>();
}
