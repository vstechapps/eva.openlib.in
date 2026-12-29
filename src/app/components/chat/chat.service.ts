import { Injectable } from "@angular/core";
import { BehaviorSubject, Observable } from "rxjs";

enum ChatState{
    LISTENING,
    SPEAKING,
    IDLE
}

enum ChatEvent{
    SPEAK,
    LISTEN,
    IDLE
}

@Injectable({
  providedIn: 'root'
})
export class ChatService {

   public mode: BehaviorSubject<ChatState> = new BehaviorSubject<ChatState>(ChatState.IDLE);

   listen():void(){
    // if current state is IDLE, then change it to LISTENING and then Speech.start()
    // if current state is SPEAKING, then return and do nothing
    

   }


   speak(text: string): void {
    if current chat is in sp
   }
    
}