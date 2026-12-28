import { Component, EventEmitter, Input, Output } from '@angular/core';
import type { AssistantAction } from '../../models/assistant.models';
import { FirebaseEvent, FirebaseListener } from '../../services/firebase.listener';
import { ActionExecutor } from '../../services/actions.executor';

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

  constructor(private firebaseListener: FirebaseListener,private actionExecutor: ActionExecutor) {
    this.firebaseListener.events$.subscribe((event) => this.handleFirebaseEvent(event));
    if(Speech!=null && Speech!=undefined){
      Speech.init();
    }
  }

  private handleFirebaseEvent(event: FirebaseEvent): void {
    if (event.type === Speech.SPEECH_EVENT && event.data!=null && event.data.action === Speech.EVENT_INPUT) {
      this.text = event.data.text;
      console.log('Speech input received:', this.text);
      this.actionExecutor.process(this.text);
    }
    if (event.type === Speech.SPEECH_EVENT && event.data!=null && event.data.action === Speech.EVENT_END) {
      this.isListening = false;
    }
    if (event.type === Speech.SPEECH_EVENT && event.data!=null && event.data.action === Speech.EVENT_ERROR) {
      this.isListening = false;
      this.text= event.data.text;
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
