const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-typescript-module.cjs');
const model = load('../../src/app/services/todo/todo.model.ts');
const { TodoService } = load('../../src/app/services/todo/todo.service.ts', {
  '@angular/core': {
    Injectable: () => target => target,
    signal: initial => {
      let value = initial;
      const read = () => value;
      read.set = next => { value = next; };
      read.asReadonly = () => read;
      return read;
    },
  },
  './todo.model': model,
});

test('parses dates and explicit todo commands', () => {
  const now = new Date(2026, 11, 31, 12);
  assert.deepEqual(model.parseTodoCommand('Add todo buy groceries tomorrow', now),
    { action: 'add', name: 'buy groceries', date: '2027-01-01' });
  assert.deepEqual(model.parseTodoCommand('delete todo pay rent on 2027-01-03', now),
    { action: 'delete', name: 'pay rent', date: '2027-01-03' });
  assert.equal(model.parseTodoCommand('add todo buy groceries', now).action, 'invalid');
  assert.equal(model.parseTodoCommand('start timer', now), null);
  assert.equal(model.isCalendarDate('2027-02-30'), false);
});

test('loads pages, sorts upcoming todos and persists add and deletion markers', async t => {
  const old = global.Firebase;
  t.after(() => { global.Firebase = old; });
  const docs = new Map([
    ['a', { name: 'Later', date: '2099-12-31' }],
    ['b', { name: 'Earlier', date: '2099-01-01' }],
  ]);
  let initCount = 0;
  global.Firebase = {
    init: async () => { initCount++; },
    read: async (collection, { lastDoc }) => {
      assert.equal(collection, 'todo');
      const all = [...docs].map(([id, data]) => ({ id, ...data }));
      return lastDoc
        ? { data: all.slice(1), hasMore: false, lastDoc: null }
        : { data: all.slice(0, 1), hasMore: all.length > 1, lastDoc: all.length > 1 ? 'cursor' : null };
    },
    write: async (collection, id, data) => {
      assert.equal(collection, 'todo');
      docs.set(id, { ...docs.get(id), ...data });
    },
  };
  const service = new TodoService();
  await service.load();
  assert.deepEqual(service.todos().map(item => item.name), ['Earlier', 'Later']);
  await service.execute({ action: 'add', name: 'Middle', date: '2099-06-01' });
  assert.deepEqual(service.todos().map(item => item.name), ['Earlier', 'Middle', 'Later']);
  await service.execute({ action: 'delete', name: 'Earlier' });
  assert.equal(docs.get('b').deleted, true);
  assert.deepEqual(service.todos().map(item => item.name), ['Middle', 'Later']);
  assert.equal(initCount, 1);
});
