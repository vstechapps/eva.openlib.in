const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Subject } = require('rxjs');
const loadTypeScriptModule = require('./load-typescript-module.cjs');

const plans = loadTypeScriptModule('../../src/app/services/executors/plans.const.ts');
const { PlanExecutor } = loadTypeScriptModule('../../src/app/services/executors/plan.executor.service.ts', {
  '@angular/core': { Injectable: () => target => target },
  './plans.const': plans,
});

function createExecutor(t) {
  const events = new Subject();
  const announcements = [];
  const commands = [];
  const executor = new PlanExecutor(
    { speak: text => announcements.push(text) },
    { events$: events },
    { process: text => commands.push(text) },
  );
  t.after(() => executor.ngOnDestroy());
  const send = action => events.next({ type: 'PLANS', data: { action, id: 'workout' } });
  return { send, announcements, commands };
}

test('plan tasks are announced in order after their durations', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { send, announcements, commands } = createExecutor(t);
  send('start');
  assert.deepEqual(announcements, ['Starting Daily Workout Plan', 'Starting Task Warmup for 3 minutes']);
  t.mock.timers.tick(179999);
  assert.equal(announcements.length, 2);
  t.mock.timers.tick(1);
  assert.equal(announcements[2], 'Starting Task 50 Pushups for 1 minute');
  assert.deepEqual(commands, ['start timer for 3 minutes', 'start timer for 1 minute']);
});

test('restarting a plan cancels its previous timer', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { send, announcements } = createExecutor(t);
  send('start');
  t.mock.timers.tick(60000);
  send('start');
  t.mock.timers.tick(120000);
  assert.equal(announcements.length, 4);
  t.mock.timers.tick(60000);
  assert.equal(announcements[4], 'Starting Task 50 Pushups for 1 minute');
});

test('resume restarts the paused task and its full timer', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const { send, announcements, commands } = createExecutor(t);
  send('start');
  t.mock.timers.tick(60000);
  send('pause');
  t.mock.timers.tick(300000);
  send('resume');
  assert.equal(announcements.at(-1), 'Resuming Task Warmup for 3 minutes');
  assert.deepEqual(commands, ['start timer for 3 minutes', 'stop timer', 'start timer for 3 minutes']);
  t.mock.timers.tick(179999);
  assert.equal(announcements.at(-1), 'Resuming Task Warmup for 3 minutes');
  t.mock.timers.tick(1);
  assert.equal(announcements.at(-1), 'Starting Task 50 Pushups for 1 minute');
});

test('finish cancels remaining tasks, including while paused', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const { send, announcements } = createExecutor(t);
  send('start');
  send('pause');
  send('finish');
  send('resume');
  t.mock.timers.tick(600000);
  assert.equal(announcements.at(-1), 'Finished Daily Workout Plan');
  assert.equal(announcements.length, 4);
});

test('next and previous restart the selected task and cancel the old timer', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const { send, announcements, commands } = createExecutor(t);
  send('start');
  t.mock.timers.tick(60000);
  send('next');
  assert.equal(announcements.at(-1), 'Starting Task 50 Pushups for 1 minute');
  send('pause');
  send('previous');
  assert.equal(announcements.at(-1), 'Starting Task Warmup for 3 minutes');
  assert.deepEqual(commands, [
    'start timer for 3 minutes', 'stop timer', 'start timer for 1 minute',
    'stop timer', 'stop timer', 'start timer for 3 minutes',
  ]);
  t.mock.timers.tick(179999);
  assert.equal(announcements.at(-1), 'Starting Task Warmup for 3 minutes');
  t.mock.timers.tick(1);
  assert.equal(announcements.at(-1), 'Starting Task 50 Pushups for 1 minute');
});

test('navigation respects the first and last task', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { send, announcements } = createExecutor(t);
  send('start');
  send('previous');
  assert.equal(announcements.at(-1), 'Already on the first task');
  for (let i = 0; i < plans.PLANS[0].tasks.length; i++) send('next');
  assert.equal(announcements.at(-1), 'Finished Daily Workout Plan');
  const count = announcements.length;
  t.mock.timers.tick(600000);
  assert.equal(announcements.length, count);
});
