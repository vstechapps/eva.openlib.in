import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import type { AssistantAction } from '../../models/assistant.models';
import { FirebaseEvent, FirebaseListener } from '../../services/firebase.listener';
import { ActionExecutor } from '../../services/actions.executor';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-chat',
  standalone: true,
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.css',
})
export class ChatComponent implements OnDestroy {
  isListening = false;
  text = '';

  readonly waveformBars = Array.from({ length: 13 }, (_, index) => index);
  private readonly inactivityTimeoutMs = 2 * 60 * 1000;
  private inactivityTimeout?: ReturnType<typeof setTimeout>;
  private readonly eventSubscription: Subscription;
  private shouldListen = false;

  constructor(private firebaseListener: FirebaseListener, private actionExecutor: ActionExecutor) {
    this.eventSubscription = this.firebaseListener.events$.subscribe((event) => this.handleFirebaseEvent(event));
    if(Speech!=null && Speech!=undefined){
      Speech.init();
    }
    if(Voice!=null && Voice!=undefined){
      Voice.init();
    }
  }

  ngOnDestroy(): void {
    this.clearInactivityTimeout();
    this.eventSubscription.unsubscribe();
    if (this.shouldListen || this.isListening) {
      this.shouldListen = false;
      Speech.stop();
    }
  }

  private handleFirebaseEvent(event: FirebaseEvent): void {
    if (event.type === Speech.SPEECH_EVENT && event.data!=null) {
      if(event.data.action === Speech.EVENT_START){
        this.isListening = true;
      }
      if(event.data.action === Speech.EVENT_INPUT){
        this.text = event.data.text;
        if (this.shouldListen) {
          this.resetInactivityTimeout();
        }
        console.log('Speech input received:', this.text);
        this.actionExecutor.process(this.text);
      }
      if(event.data.action === Speech.EVENT_END){
        this.isListening = false;
        if (this.shouldListen) {
          setTimeout(() => {
            Speech.start();
          }, 100); // Delay to allow for any pending operations
        }
      }
      if(event.data.action === Speech.EVENT_ERROR){
        this.isListening = false;
        this.shouldListen = false;
        this.clearInactivityTimeout();
        this.text= event.data.text;
      }
    }
    if(event.type=="LISTENING" && event.data!=null && event.data.action==="stop"){
      this.shouldListen = false;
      this.clearInactivityTimeout();
      Speech.stop();
      Voice.speak('Listening stopped');
    }
  }

  listenClick() {
    if (!this.shouldListen && !this.isListening) {
      this.shouldListen = true;
      this.resetInactivityTimeout();
      Speech.start();
    }else{
      this.shouldListen = false;
      this.clearInactivityTimeout();
      Speech.stop();
    }
  }

  private resetInactivityTimeout(): void {
    this.clearInactivityTimeout();
    this.inactivityTimeout = setTimeout(() => {
      this.shouldListen = false;
      this.inactivityTimeout = undefined;
      Speech.stop();
    }, this.inactivityTimeoutMs);
  }

  private clearInactivityTimeout(): void {
    if (this.inactivityTimeout !== undefined) {
      clearTimeout(this.inactivityTimeout);
      this.inactivityTimeout = undefined;
    }
  }
}
