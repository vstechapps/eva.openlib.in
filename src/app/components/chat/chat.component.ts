import { Component, EventEmitter, Input, Output } from '@angular/core';
import type { AssistantAction } from '../../models/assistant.models';
import { FirebaseEvent, FirebaseListener } from '../../services/firebase.listener';

@Component({
  selector: 'app-chat',
  standalone: true,
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.css',
})
export class ChatComponent {
  isListening = false;
  text = '';

  readonly waveformBars = Array.from({ length: 13 }, (_, index) => index);

  constructor(private firebaseListener: FirebaseListener) {
    this.firebaseListener.events$.subscribe((event) => this.handleFirebaseEvent(event));
    if(Speech!=null && Speech!=undefined){
      Speech.init();
    }
  }

  private handleFirebaseEvent(event: FirebaseEvent): void {
    if (event.type === 'SpeechInput' && event.data!=null) {
      this.text = event.data.text;
    }
    if (event.type === 'SpeechEnd') {
      this.isListening = false;
    }
  }

  listenClick() {
    if(!this.isListening) {
      Speech.start();
      this.isListening = true;
    }else{
      Speech.stop();
      this.isListening = false;
    }
  }
}
