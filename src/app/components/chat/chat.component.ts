import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import type { AssistantAction } from '../../models/assistant.models';
import { FirebaseEvent, FirebaseListener } from '../../services/firebase.listener';
import { ActionExecutor } from '../../services/actions.executor';
import { Subscription } from 'rxjs';
import { WakeWordService, WakeWordStatus } from '../../services/wake-word.service';

@Component({
  selector: 'chat',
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
  private readonly wakeWordStatusSubscription: Subscription;
  private readonly wakeWordSubscription: Subscription;
  private shouldListen = false;
  private wakeTriggered = false;
  wakeWordStatus: WakeWordStatus = {
    phase: 'loading',
    message: 'Loading the wake-word model…',
    wakeExamples: 0,
    noiseExamples: 0,
  };

  constructor(
    private firebaseListener: FirebaseListener,
    private actionExecutor: ActionExecutor,
    readonly wakeWordService: WakeWordService,
  ) {
    this.eventSubscription = this.firebaseListener.events$.subscribe((event) => this.handleFirebaseEvent(event));
    this.wakeWordStatusSubscription = this.wakeWordService.status$.subscribe((status) => {
      this.wakeWordStatus = status;
    });
    this.wakeWordSubscription = this.wakeWordService.wakeWordDetected$.subscribe(() => {
      this.startSpeechAfterWakeWord();
    });
    if(Speech!=null && Speech!=undefined){
      Speech.init();
    }
    if(Voice!=null && Voice!=undefined){
      Voice.init();
    }
    void this.wakeWordService.initialize()
      .then(() => this.wakeWordService.resume())
      .catch((error: unknown) => console.error('Wake-word initialization failed:', error));
  }

  ngOnDestroy(): void {
    this.clearInactivityTimeout();
    this.eventSubscription.unsubscribe();
    this.wakeWordStatusSubscription.unsubscribe();
    this.wakeWordSubscription.unsubscribe();
    void this.wakeWordService.stop();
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
        if (this.wakeTriggered) {
          this.wakeTriggered = false;
          this.shouldListen = false;
          this.clearInactivityTimeout();
          void this.resumeWakeWordListening();
        } else if (this.shouldListen) {
          setTimeout(() => {
            if (this.shouldListen) {
              Speech.start();
            }
          }, 100); // Delay to allow for any pending operations
        } else {
          void this.resumeWakeWordListening();
        }
      }
      if(event.data.action === Speech.EVENT_ERROR){
        this.isListening = false;
        this.shouldListen = false;
        this.wakeTriggered = false;
        this.clearInactivityTimeout();
        this.text= event.data.text;
        void this.resumeWakeWordListening();
      }
    }
    if(event.type=="LISTENING" && event.data!=null && event.data.action==="stop"){
      this.shouldListen = false;
      this.clearInactivityTimeout();
      Speech.stop();
      Voice.speak('Listening stopped');
    }
  }

  async listenClick(): Promise<void> {
    if (!this.shouldListen && !this.isListening) {
      this.shouldListen = true;
      this.wakeTriggered = false;
      this.resetInactivityTimeout();
      try {
        await this.wakeWordService.pause();
        if (this.shouldListen) {
          Speech.start();
        }
      } catch (error: unknown) {
        this.shouldListen = false;
        this.clearInactivityTimeout();
        console.error('Could not start speech recognition:', error);
        await this.resumeWakeWordListening();
      }
    }else{
      this.shouldListen = false;
      this.clearInactivityTimeout();
      Speech.stop();
    }
  }

  private startSpeechAfterWakeWord(): void {
    if (this.shouldListen) {
      return;
    }

    this.shouldListen = true;
    this.wakeTriggered = true;
    this.resetInactivityTimeout();
    
    let greet = ["Hi","Hey","Hello","Yes"][Math.floor(Math.random() * 4)];
    Voice.speak(greet);
    setTimeout(() => {
      Speech.start();
    }, 200); // Delay to allow for Speak to finish before starting speech recognition
  }

  private async resumeWakeWordListening(): Promise<void> {
    try {
      await this.wakeWordService.resume();
    } catch (error: unknown) {
      console.error('Could not resume wake-word listening:', error);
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
