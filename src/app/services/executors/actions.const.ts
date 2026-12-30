export interface Action {
    name: string;
    expressions: string[];
    variables?: { name: string; type: string; match?: string }[];
    execute: (action?: any) => void;
    params?: any;
}


export const ACTIONS:Action[] = [
  {
    name: 'startTimer',
    expressions: ['start|begin', 'time|timer|countdown|stopwatch'],
    variables: [
      { name: 'name', type: 'string', match: 'time|timer|countdown|stopwatch' },
      { name: 'duration', type: 'number' },
      { name: 'units', type: 'string', match: 'seconds|minute|minutes|hours' },
    ],
    execute: (action:any) => {
      let duration = null
      if(action.params!=null && action.params.duration!=null && action.params.units!=null){
        duration = action.params.duration + action.params.units[0];
      }
      Firebase.publish('TIMER', { action: 'start', duration: duration });
    },
  },
  {
    name: 'stopTimer',
    expressions: ['stop|end', 'time|timer|countdown|stopwatch'],
    execute: () => {
      Firebase.publish('TIMER', { action: 'stop' });
    },
  },
  {
    name: 'stopListening',
    expressions: ['stop|end', 'listen'],
    execute: () => {
      Firebase.publish('LISTENING', { action: 'stop' });
    },
  },
  {
    name: 'answerQuestion',
    expressions: ['why|how|what|who|where|when|explain|define|describe|tell me about'],
    execute: () => {
      Voice.speak("Let me check with Gemini AI and get back to you with answer.");
      setTimeout(() => {
        Voice.speak('Gemini AI Integration is not yet implemented. Please check back later.');
      }, 2000);
    }
  },
  {
    name: 'startPlan',
    expressions: ['start|execute','plan'],
    variables: [
      { name: 'id', type: 'string', match: 'workout' }
    ],
    execute: (action:any) => {
      Firebase.publish("PLANS",{action:"start", id:action.params.id});
    }
  },
  {
    name: 'pausePlan',
    expressions: ['stop|pause|break','plan'],
    variables: [
      { name: 'id', type: 'string', match: 'workout' }
    ],
    execute: (action:any) => {
      Firebase.publish("PLANS",{action:"pause", id:action.params.id});
    }
  },
  {
    name: 'resumePlan',
    expressions: ['resume|continue','plan'],
    variables: [
      { name: 'id', type: 'string', match: 'workout' }
    ],
    execute: (action:any) => {
      Firebase.publish("PLANS",{action:"resume", id:action.params.id});
    }
  },
  {
    name: 'finishPlan',
    expressions: ['finish|complete','plan'],
    variables: [
      { name: 'id', type: 'string', match: 'workout' }
    ],
    execute: (action:any) => {
      Firebase.publish("PLANS",{action:"finish", id:action.params.id});
    }
  },
  {
    name: 'nextTask',
    expressions: ['next|skip', 'task'],
    execute: () => {
      Firebase.publish('PLANS', { action: 'next' });
    }
  },
  {
    name: 'previousTask',
    expressions: ['previous|prior|back', 'task'],
    execute: () => {
      Firebase.publish('PLANS', { action: 'previous' });
    }
  }
];
