import { Injectable } from "@angular/core";
import { AnyAttrs } from "@tensorflow/tfjs";
import { FirebaseEvent, FirebaseListener } from "./firebase.listener";
import { SequentialEventQueue } from "./sequential.event.queue";
import { Subscription } from "rxjs";
import { WakeWordEngine } from "./wake-word-engine";
import { ActionExecutor } from "./executors/actions.executor";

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

    constructor(private firebaseListener:FirebaseListener,private wakeWordEngine:WakeWordEngine,
        private readonly actionExecutor: ActionExecutor){
        this.wakeWordEngine.initialize();
        this.wakeWordDetectSub = this.wakeWordEngine.wakeWordDetected$.subscribe(()=>this.wakeWordDetected());
        this.fbSubscription = this.firebaseListener.events$.subscribe((event) => this.handleFirebaseEvent(event));
    }

    private wakeWordDetected(){
        let greet = ["Hi","Hey","Hello","Yes"][Math.floor(Math.random() * 4)];
        this.speak(greet);
        this.listen();
    }

    private handleFirebaseEvent(event:FirebaseEvent){
        if (!event.data) return;
        if (event.type === Speech.SPEECH_EVENT && event.data.action === Speech.EVENT_INPUT) {
            const response = this.actionExecutor.process(event.data.text);
            if (response) void response.then(text => this.speak(text));
            return;
        }
        if (event.type === Voice.VOICE_EVENT &&
            (event.data.action === Voice.EVENT_END || event.data.action === Voice.EVENT_ERROR)) {
            if (this.state === EvaEngineState.SPEAKING) this.completeActivity();
            return;
        }
        if (event.type === Speech.SPEECH_EVENT && event.data.action === Speech.EVENT_END) {
            if (this.state === EvaEngineState.LISTENING) this.completeActivity();
            return;
        }
        // A speech error is followed by the browser's end event. Wait for it
        // before allowing wake-word capture to restart.
        if(event.type==Speech.SPEECH_EVENT && event.data.action==Speech.EVENT_START){
            this.state = EvaEngineState.LISTENING;
            void this.wakeWordEngine.pause().catch(error => console.error('Wake-word pause failed:', error));
        }
        if(event.type==Voice.VOICE_EVENT && event.data.action==Voice.EVENT_START){
            this.state=EvaEngineState.SPEAKING;
            void this.wakeWordEngine.pause().catch(error => console.error('Wake-word pause failed:', error));
        }
    }

    private completeActivity(): void {
        this.state = EvaEngineState.IDLE;
        // A queued listen or utterance owns the next audio handoff.
        if (this.queue.size === 0) {
            void this.wakeWordEngine.resume().catch(error => console.error('Wake-word resume failed:', error));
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
        void this.queue.enqueue(async () => {
            this.state = EvaEngineState.SPEAKING;
            try {
                await this.wakeWordEngine.pause();
                Voice.speak(text);
            } catch (error) {
                this.completeActivity();
                throw error;
            }
        }).catch(error => console.error('Could not speak:', error));
    }

    public listen():void{
        void this.queue.enqueue(async () => {
            this.state = EvaEngineState.LISTENING;
            try {
                await this.wakeWordEngine.pause();
                Speech.start();
            } catch (error) {
                this.completeActivity();
                throw error;
            }
        }).catch(error => console.error('Could not start speech recognition:', error));
    }



}
