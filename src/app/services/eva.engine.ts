import { Injectable } from "@angular/core";
import { AnyAttrs } from "@tensorflow/tfjs";
import { FirebaseEvent, FirebaseListener } from "./firebase.listener";
import { SequentialEventQueue } from "./sequential.event.queue";
import { Subscription } from "rxjs";
import { WakeWordEngine } from "./wake-word-engine";

enum EvaEngineState {
    IDLE,
    LISTENING,
    SPEAKING,
    THINKING
}

/** Eva Engine is responsible for orchestration of Speech / Voice / Action Execution */

/** State Transitions
 * 
 * IDLE -> Voice.start() -> SPEAKING
 * SPEAKING -> Voice.end() -> IDLE
 * IDLE -> Speech.start() -> LISTENING
 * LISTENING -> Speech.end() -> IDLE
 * 
 */
@Injectable({ providedIn: 'root' })
export class EvaEngine {

   private state:EvaEngineState = EvaEngineState.IDLE

   private readonly queue = new SequentialEventQueue({
        maxLimit: 10,
        intervalMs: 100,
        overflowPolicy: 'drop-oldest',
        // Gate queue execution so queued events only pop when not mid-greeting or mid-listening
        canRun: () => this.state === EvaEngineState.IDLE,
        onError: (err) => console.error('[SequentialEventQueue Error]', err),
    });

    private readonly fbSubscription: Subscription;
    private readonly wakeWordDetectSub: Subscription;

    constructor(private firebaseListener:FirebaseListener,private wakeWordEngine:WakeWordEngine){
        this.wakeWordEngine.initialize();
        this.wakeWordDetectSub = this.wakeWordEngine.wakeWordDetected$.subscribe(()=>this.wakeWordDetected());
        this.fbSubscription = this.firebaseListener.events$.subscribe((event) => this.handleFirebaseEvent(event));
    }

    private wakeWordDetected(){
        this.wakeWordEngine.pause();
        let greet = ["Hi","Hey","Hello","Yes"][Math.floor(Math.random() * 4)];
        setTimeout(()=>this.speak(greet), 100);
        setTimeout(()=>this.listen(), 200);
    }

    private handleFirebaseEvent(event:FirebaseEvent){
        if(event.type==Voice.VOICE_EVENT && event.data.action==Voice.EVENT_END){
            this.state = EvaEngineState.IDLE;
            this.wakeWordEngine.resume();
        }
        if(event.type==Voice.VOICE_EVENT && event.data.action==Voice.EVENT_ERROR){
            this.state = EvaEngineState.IDLE;
            this.wakeWordEngine.resume();
        }
        if(event.type==Speech.SPEECH_EVENT && event.data.action==Speech.EVENT_END){
            this.state = EvaEngineState.IDLE;
            this.wakeWordEngine.resume();
        }
        if(event.type==Speech.SPEECH_EVENT && event.data.action==Speech.EVENT_ERROR){
            this.state = EvaEngineState.IDLE;
            this.wakeWordEngine.resume();
        }
        if(event.type==Speech.SPEECH_EVENT && event.data.action==Speech.EVENT_START){
            this.state = EvaEngineState.LISTENING;
            this.wakeWordEngine.pause();
        }
        if(event.type==Voice.VOICE_EVENT && event.data.action==Voice.EVENT_START){
            this.state=EvaEngineState.SPEAKING;
            this.wakeWordEngine.pause();
        }
    }

    public start(): void {
        if(Speech!=null && Speech!=undefined){
            Speech.init();
        }
        if(Voice!=null && Voice!=undefined){
            Voice.init();
        }
        this.wakeWordEngine.start()
        .catch((error: unknown) => console.error('WakeWordEngine Initialization failed:', error));
        this.queue.start();
    }

    public stop(): void {
        this.wakeWordEngine.stop();
        Speech.stop();
        this.queue.stop();
        this.fbSubscription.unsubscribe();
        this.wakeWordDetectSub.unsubscribe();
        this.queue.clear('Engine stopped');
    }

    public speak(text:string):void{
        this.queue.enqueue(async () => {
            Voice.speak(text);
        });
    }

    public listen():void{
        this.queue.enqueue(async () => {
            Speech.start();
        });
    }



}