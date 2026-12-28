import { Injectable } from '@angular/core';
import { FirebaseEvent, FirebaseListener } from './firebase.listener';

@Injectable({
  providedIn: 'root'
})
export class ActionExecutor {

    constructor(private firebaseListener:FirebaseListener) {
    }

    public process(text: string): void {
        const action = this.parseAction(text);
        if (action) {
            action.execute();
        }
    }


    private actions = [
        {name:'startTimer',expressions:["start|begin","timer"],execute:()=>{
           Firebase.publish('TIMER',{action:'start'});
        }},
        {name:'stopTimer',expressions:["stop|end","timer"],execute:()=>{
           Firebase.publish('TIMER',{action:'stop'});
        }},
        {name:'stopListening',expressions:["stop|end","listen"],execute:()=>{
           Firebase.publish('LISTENING',{action:'stop'});
           Voice.speak('Listening stopped');
        }}
    ]

    private parseAction(text:string):any|null{
        for(let action of this.actions){
            let matched = true;
            for(let expression of action.expressions){
                let regex = new RegExp(expression,"i");
                if(!regex.test(text)){
                    matched = false;
                    break;
                }
            }
            if(matched){
                console.log(`Action matched: ${action.name}`);
                return action;
            }
        }
        return null;
    }
}