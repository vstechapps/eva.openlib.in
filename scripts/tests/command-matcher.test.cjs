const assert = require('node:assert/strict');
const test = require('node:test');
const loadTypeScriptModule = require('./load-typescript-module.cjs');
const { CommandMatcherService } = loadTypeScriptModule('../../src/app/services/command-matcher.service.ts', {
  '@angular/core': { Injectable: () => (target) => target },
});

test('matches normalized deterministic navigation commands', () => {
  const matcher = new CommandMatcherService();

  assert.deepEqual(matcher.match('Open settings!'), {
    action: 'navigate',
    args: { route: '/settings' },
    confidence: 1,
    source: 'pattern',
    explanation: 'Opened settings.',
  });
  assert.equal(matcher.match('Go to routines')?.args['route'], '/routines');
});

test('asks for a guarded clear-chat action and leaves unknown requests unresolved', () => {
  const matcher = new CommandMatcherService();

  assert.equal(matcher.match('clear chat')?.action, 'clear_chat');
  assert.equal(matcher.match('search for pizza'), null);
});
