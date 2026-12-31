const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-typescript-module.cjs');
const model = load('../../src/app/services/tasks/tasks.model.ts');
const { TasksService } = load('../../src/app/services/tasks/tasks.service.ts', {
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
  './tasks.model': model,
});

test('parses dates and explicit task commands', () => {
  const now = new Date(2026, 11, 31, 12);
  assert.deepEqual(model.parseTaskCommand('Add task buy groceries tomorrow', now),
    { action: 'add', name: 'buy groceries', date: '2027-01-01' });
  assert.deepEqual(model.parseTaskCommand('delete task pay rent on 2027-01-03', now),
    { action: 'delete', name: 'pay rent', date: '2027-01-03' });
  assert.deepEqual(model.parseTaskCommand('add task buy groceries', now),
    { action: 'add', name: 'buy groceries', date: '2026-12-31' });
  assert.deepEqual(model.parseTaskCommand('list all tasks', now), { action: 'list' });
  assert.deepEqual(model.parseTaskCommand('complete task buy groceries', now),
    { action: 'complete', name: 'buy groceries', date: undefined });
  assert.deepEqual(model.parseTaskCommand('mark task pay rent as complete on 2027-01-03', now),
    { action: 'complete', name: 'pay rent', date: '2027-01-03' });
  assert.deepEqual(model.parseTaskCommand('mark buy groceries as complete', now),
    { action: 'complete', name: 'buy groceries', date: undefined });
  assert.equal(model.parseTaskCommand('start timer', now), null);
  assert.equal(model.isCalendarDate('2027-02-30'), false);
});

test('loads pages, sorts upcoming tasks and persists add and deletion markers', async t => {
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
      assert.equal(collection, 'tasks');
      const all = [...docs].map(([id, data]) => ({ id, ...data }));
      return lastDoc
        ? { data: all.slice(1), hasMore: false, lastDoc: null }
        : { data: all.slice(0, 1), hasMore: all.length > 1, lastDoc: all.length > 1 ? 'cursor' : null };
    },
    write: async (collection, id, data) => {
      assert.equal(collection, 'tasks');
      docs.set(id, { ...docs.get(id), ...data });
    },
  };
  const service = new TasksService();
  await service.load();
  assert.deepEqual(service.tasks().map(item => item.name), ['Earlier', 'Later']);
  await service.execute({ action: 'add', name: 'Middle', date: '2099-06-01' });
  assert.deepEqual(service.tasks().map(item => item.name), ['Earlier', 'Middle', 'Later']);
  await service.execute({ action: 'delete', name: 'Earlier' });
  assert.equal(docs.get('b').deleted, true);
  assert.deepEqual(service.tasks().map(item => item.name), ['Middle', 'Later']);
  assert.equal(initCount, 1);
  assert.match(await service.execute({ action: 'complete', name: 'Middle' }), /Please say yes or no/);
  assert.equal(service.awaitingCompletion, true);
  await service.confirmCompletion(false);
  assert.equal(service.tasks().find(item => item.name === 'Middle').completed, false);
  await service.execute({ action: 'complete', name: 'Middle' });
  assert.match(await service.confirmCompletion(true), /Marked Middle as complete/);
  assert.equal(service.tasks().find(item => item.name === 'Middle').completed, true);
  const spokenList = await service.execute({ action: 'list' });
  assert.match(spokenList, /Later/);
  assert.doesNotMatch(spokenList, /Middle/);
  const remaining = service.tasks().find(item => item.name === 'Later');
  await service.complete(remaining.id);
  assert.equal(await service.execute({ action: 'list' }), 'You have no incomplete tasks.');
});
