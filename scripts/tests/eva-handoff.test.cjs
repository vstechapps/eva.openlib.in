const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Subject } = require('rxjs');
const loadTypeScriptModule = require('./load-typescript-module.cjs');

const queue = loadTypeScriptModule('../../src/app/services/sequential.event.queue.ts');
const { EvaEngine } = loadTypeScriptModule('../../src/app/services/eva.engine.ts', {
  '@angular/core': { Injectable: () => target => target },
  './sequential.event.queue': queue,
});

test('greeting hands off to listening before wake-word capture resumes', async t => {
  const oldSpeech = global.Speech;
  const oldVoice = global.Voice;
  const calls = [];
  global.Speech = {
    SPEECH_EVENT: 'SPEECH', EVENT_START: 'START', EVENT_END: 'END', EVENT_ERROR: 'ERROR',
    start: () => calls.push('listen'),
  };
  global.Voice = {
    VOICE_EVENT: 'VOICE', EVENT_START: 'START', EVENT_END: 'END', EVENT_ERROR: 'ERROR',
    speak: () => calls.push('speak'),
  };
  t.after(() => { global.Speech = oldSpeech; global.Voice = oldVoice; });
  const events = new Subject();
  const detected = new Subject();
  const wake = {
    wakeWordDetected$: detected,
    initialize: async () => {},
    pause: async () => { calls.push('pause'); },
    resume: async () => { calls.push('resume'); },
  };
  const engine = new EvaEngine({ events$: events }, wake);
  detected.next();
  await engine.queue.tick();
  assert.deepEqual(calls, ['pause', 'speak']);
  events.next({ type: 'VOICE', data: { action: 'END' } });
  assert.equal(calls.includes('resume'), false);
  await engine.queue.tick();
  assert.deepEqual(calls, ['pause', 'speak', 'pause', 'listen']);
  events.next({ type: 'SPEECH', data: { action: 'ERROR' } });
  assert.equal(calls.includes('resume'), false);
  events.next({ type: 'SPEECH', data: { action: 'END' } });
  assert.equal(calls.at(-1), 'resume');
  engine.fbSubscription.unsubscribe();
  engine.wakeWordDetectSub.unsubscribe();
});

test('speech wrapper emits END on session end, not audioend', () => {
  const messages = [];
  let recognition;
  class Recognition {
    constructor() { recognition = this; this.listeners = {}; }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    start() {}
    stop() {}
  }
  const window = {
    SpeechRecognition: Recognition,
    location: { origin: 'https://example.test' },
    postMessage: message => messages.push(message),
  };
  const source = fs.readFileSync(path.join(__dirname, '../../public/assets/imports/speech.min.js'), 'utf8');
  vm.runInNewContext(source, { window, console, Date });
  assert.equal(window.Speech.init(), true);
  window.Speech.start();
  assert.equal(messages.length, 0);
  recognition.listeners.start();
  assert.equal(messages[0].data.action, 'START');
  assert.equal(messages.length, 1);
  recognition.listeners.end();
  assert.equal(messages[1].data.action, 'END');
});
