import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import type { AssistantAction } from '../../models/assistant.models';
import { FirebaseEvent, FirebaseListener } from '../../services/firebase.listener';
import { ActionExecutor } from '../../services/executors/actions.executor';
import { Subscription } from 'rxjs';
import { WakeWordEngine } from '../../services/wake-word-engine';
import type { WakeWordStatus } from '../../models/wake-word.types';
import { EvaEngine } from '../../services/eva.engine';
import { UserService } from '../../services/user.service';
import { User } from '../../models/app.models';

@Component({
  selector: 'chat',
  standalone: true,
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.css',
})
export class ChatComponent implements OnDestroy {
  text = '';
  isListening:boolean = false;
  public user?:User;

  readonly waveformBars = Array.from({ length: 10 }, (_, index) => index);
  private readonly eventSubscription: Subscription;
  private readonly wakeWordStatusSubscription: Subscription;
  private readonly wakeWordDetected: Subscription;
  wakeWordStatus: WakeWordStatus = {
    phase: 'loading',
    message: 'Loading EVA Engine',
  };

  constructor(
    private firebaseListener: FirebaseListener,
    private actionExecutor: ActionExecutor,
    readonly wakeWordEngine: WakeWordEngine,
    readonly evaEngine: EvaEngine,
    private userService:UserService
  ) {
    this.evaEngine.start();
    this.eventSubscription = this.firebaseListener.events$.subscribe((event) => this.handleFirebaseEvent(event));
    this.wakeWordStatusSubscription = this.wakeWordEngine.status$.subscribe((status) => {
      if(status.phase=="listening"){
        this.wakeWordStatus = status;
      }
    });
    this.wakeWordDetected = this.wakeWordEngine.wakeWordDetected$.subscribe(()=>{
      this.isListening=true;
    });
    this.userService.user$.subscribe(()=>this.user=this.userService.user);
  }

  ngOnDestroy(): void {
    this.eventSubscription.unsubscribe();
    this.wakeWordStatusSubscription.unsubscribe();
    this.evaEngine.stop();
  }

  private handleFirebaseEvent(event: FirebaseEvent): void {
    if (event.type === Speech.SPEECH_EVENT && event.data!=null) {
      if(event.data.action === Speech.EVENT_INPUT){
        this.text = event.data.text;
        console.log('Speech input received:', this.text);
        this.actionExecutor.process(this.text);
      }
      if(event.data.action === Speech.EVENT_END){
        this.isListening = false;
      }
      if(event.data.action === Speech.EVENT_ERROR){
        this.isListening = false;
        this.text= event.data.text;
      }
    }
    if(event.type=="LISTENING" && event.data!=null && event.data.action==="stop"){
      Speech.stop();
      this.evaEngine.speak('Listening stopped');
    }
  }

  async listenClick(): Promise<void> {
    if (!this.isListening) {
      this.evaEngine.listen();
    }else{
      Speech.stop();
    }
  }
}
