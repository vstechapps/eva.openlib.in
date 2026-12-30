import { Injectable } from '@angular/core';
import { FirebaseEvent, FirebaseListener } from '../firebase.listener';
import { ACTIONS } from './actions.const';
import { parseTodoCommand } from '../todo/todo.model';
import { TodoService } from '../todo/todo.service';

@Injectable({
  providedIn: 'root'
})
export class ActionExecutor {

    
    private actions = ACTIONS;

    constructor(private firebaseListener:FirebaseListener, private readonly todos: TodoService) {
    }

    public process(text: string): Promise<string> | undefined {
        const todo = parseTodoCommand(text);
        if (todo) {
            return this.todos.execute(todo).catch(error => {
                console.error('Todo command failed:', error);
                return 'I could not update or read your todos. Please try again.';
            });
        }
        const action = this.parseAction(text);
        if (action) {
            action.execute(action);
        }else{
            console.error(`No action matched for input: "${text}"`);
        }
        return undefined;
    }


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
                action.params = this.parseParams(text,action);
                return action;
            }
        }
        return null;
    }

    private parseParams(text:string,action:any):any{
        let params:any = {};
        if(!action.variables || action.variables.length==0){
            return params;
        }
        for(let variable of action.variables){
            if(variable.type=="string"){
                let regex = new RegExp(variable.match,"i");
                let match = regex.exec(text);
                if(match){
                    params[variable.name] = match[0];
                }
            }
            if(variable.type=="number"){
                let regex = new RegExp("\\d+","i");
                let match = regex.exec(text);
                if(match){
                    params[variable.name] = parseInt(match[0]);
                }
            }
        }
        return params;
    }
}
