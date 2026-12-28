export const ACTIONS = [
  {
    name: 'startTimer',
    expressions: ['start|begin', 'timer|countdown|stopwatch'],
    variables: [
      { name: 'name', type: 'string', match: 'timer|countdown|stopwatch' },
      { name: 'duration', type: 'number' },
      { name: 'units', type: 'string', match: 'seconds|minutes|hours' },
    ],
    execute: () => {
      Firebase.publish('TIMER', { action: 'start' });
    },
  },
  {
    name: 'stopTimer',
    expressions: ['stop|end', 'timer|countdown|stopwatch'],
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
];
