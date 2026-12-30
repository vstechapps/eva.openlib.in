import { Action } from "./actions.const";

export enum TaskType{
    TIMER
}

export interface Task{
    name:string;
    type:TaskType;
    text?:string;
    duration:string;
}

export interface Plan {
    id: string;
    name: string;
    tasks:Task[];
}

export const PLANS:Plan[] = [
    {
        id:"workout",
        name: "Daily Workout Plan",
        tasks:[
            {name:"Warmup",type:TaskType.TIMER,duration:"3m"},
            {name:"50 Pushups",type:TaskType.TIMER,duration:"1m"},
            {name:"Rest",type:TaskType.TIMER,duration:"1m"},
            {name:"50 Pushups",type:TaskType.TIMER,duration:"1m"},
            {name:"Rest",type:TaskType.TIMER,duration:"1m"},
            {name:"Dumbbell Curls Set1",type:TaskType.TIMER,duration:"2m"},
            {name:"Dumbbell Curls Set2",type:TaskType.TIMER,duration:"2m"},
            {name:"Dumbbell Curls Set2",type:TaskType.TIMER,duration:"3m"}
        ]
    }
]