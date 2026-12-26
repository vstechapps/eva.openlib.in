const assert = require('node:assert/strict');
const test = require('node:test');
const loadTypeScriptModule = require('./load-typescript-module.cjs');
const { ActionExecutorService } = loadTypeScriptModule('../../src/app/services/action-executor.service.ts', {
  '@angular/core': { Injectable: () => (target) => target },
});

function createExecutor() {
  let conversationCleared = false;
  const executor = new ActionExecutorService(
    { cancel: async () => {} },
    {
      clearConversation: () => {
        conversationCleared = true;
      },
      setPhase: () => {},
    },
  );
  return { executor, wasConversationCleared: () => conversationCleared };
}

test('rejects unknown actions and invalid navigation routes', () => {
  const { executor } = createExecutor();

  assert.throws(
    () => executor.requiresConfirmation({
      action: 'run_javascript',
      args: {},
      confidence: 1,
      source: 'llm',
    }),
    /not allowed/,
  );
  assert.throws(
    () => executor.requiresConfirmation({
      action: 'navigate',
      args: { route: '/unknown' },
      confidence: 1,
      source: 'llm',
    }),
    /Arguments.*invalid/,
  );
});

test('requires confirmation before clearing the conversation', async () => {
  const { executor, wasConversationCleared } = createExecutor();
  const action = {
    action: 'clear_chat',
    args: {},
    confidence: 1,
    source: 'pattern',
  };

  assert.equal(executor.requiresConfirmation(action), true);
  await assert.rejects(executor.execute(action), /requires confirmation/);
  assert.equal(wasConversationCleared(), false);

  assert.equal(await executor.execute(action, true), 'Conversation cleared.');
  assert.equal(wasConversationCleared(), true);
});
