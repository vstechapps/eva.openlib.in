import { Injectable, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { EvaEngine } from '../eva.engine';
import { FirebaseEvent, FirebaseListener } from '../firebase.listener';
import { Plan, PLANS, TaskType } from './plans.const';
import { ActionExecutor } from './actions.executor';

export enum PlanExecutionState {
  IDLE,
  STARTED,
  PAUSED,
  COMPLETED,
}

@Injectable({ providedIn: 'root' })
export class PlanExecutor implements OnDestroy {
  readonly plans = PLANS;
  private state = PlanExecutionState.IDLE;
  public currentPlan?: Plan;
  public taskIndex = 0;
  private taskDurations: number[] = [];
  private taskTimer?: ReturnType<typeof setTimeout>;
  private taskDeadline = 0;
  private remainingMs = 0;
  private readonly eventSubscription: Subscription;

  constructor(
    private readonly engine: EvaEngine,
    private readonly firebaseListener: FirebaseListener,
    private readonly actionExecutor: ActionExecutor
  ) {
    this.eventSubscription = this.firebaseListener.events$.subscribe(event => this.handleFirebaseEvent(event));
  }

  ngOnDestroy(): void {
    this.eventSubscription.unsubscribe();
    this.clearTaskTimer();
  }

  private handleFirebaseEvent(event: FirebaseEvent): void {
    if (event.type !== 'PLANS' || !event.data) return;
    const { action, id } = event.data;
    if (action === 'start') {
      const plan = this.plans.find(item => item.id === id);
      if (plan) this.execute(plan);
      return;
    }

    if (!this.currentPlan || (id != null && id !== this.currentPlan.id)) return;
    switch (action) {
      case 'pause': this.pause(); break;
      case 'resume': this.resume(); break;
      case 'finish': this.finish(); break;
      case 'next': this.moveTask(1); break;
      case 'previous': this.moveTask(-1); break;
    }
  }

  private execute(plan: Plan): void {
    const durations = plan.tasks.map(task => this.parseDuration(task.duration));
    if (!plan.tasks.length || plan.tasks.some(task => task.type !== TaskType.TIMER) ||
        durations.some(duration => duration === null)) {
      console.error('Cannot start plan with an invalid task or duration:', plan.id);
      return;
    }

    // Starting a plan replaces any currently running plan.
    this.clearTaskTimer();
    this.currentPlan = plan;
    this.taskDurations = durations as number[];
    this.taskIndex = 0;
    this.state = PlanExecutionState.STARTED;
    this.engine.speak('Starting ' + this.currentPlan.name);
    this.startCurrentTask();
  }

  private startCurrentTask(resuming = false): void {
    if (this.state !== PlanExecutionState.STARTED || !this.currentPlan) return;
    const task = this.currentPlan.tasks[this.taskIndex];
    if (!task) {
      this.finish();
      return;
    }

    const seconds = this.taskDurations[this.taskIndex];
    this.engine.speak((resuming ? 'Resuming Task ' : 'Starting Task ') + task.name + ' for ' + this.formatDuration(seconds));
    this.actionExecutor.process("start timer for "+this.formatDuration(seconds));
    this.remainingMs = seconds * 1000;
    this.scheduleTask();
  }

  private scheduleTask(): void {
    this.taskDeadline = Date.now() + this.remainingMs;
    this.taskTimer = setTimeout(() => {
      this.taskTimer = undefined;
      this.taskIndex++;
      this.startCurrentTask();
    }, this.remainingMs);
  }

  private pause(): void {
    if (this.state !== PlanExecutionState.STARTED || !this.currentPlan) return;
    this.remainingMs = Math.max(0, this.taskDeadline - Date.now());
    this.clearTaskTimer();
    this.actionExecutor.process("stop timer");
    this.state = PlanExecutionState.PAUSED;
    this.engine.speak('Paused ' + this.currentPlan.name);
  }

  private resume(): void {
    if (this.state !== PlanExecutionState.PAUSED || !this.currentPlan) return;
    this.state = PlanExecutionState.STARTED;
    this.startCurrentTask(true);
  }

  private moveTask(direction: 1 | -1): void {
    if (!this.currentPlan ||
        (this.state !== PlanExecutionState.STARTED && this.state !== PlanExecutionState.PAUSED)) return;
    const nextIndex = this.taskIndex + direction;
    if (nextIndex < 0) {
      this.engine.speak('Already on the first task');
      return;
    }
    this.clearTaskTimer();
    this.actionExecutor.process('stop timer');
    if (nextIndex >= this.currentPlan.tasks.length) {
      this.finish();
      return;
    }
    this.taskIndex = nextIndex;
    this.state = PlanExecutionState.STARTED;
    this.startCurrentTask();
  }

  private finish(): void {
    if (!this.currentPlan ||
        (this.state !== PlanExecutionState.STARTED && this.state !== PlanExecutionState.PAUSED)) return;
    const name = this.currentPlan.name;
    this.clearTaskTimer();
    this.state = PlanExecutionState.COMPLETED;
    this.currentPlan = undefined;
    this.remainingMs = 0;
    this.taskDeadline = 0;
    this.engine.speak('Finished ' + name);
    this.actionExecutor.process("stop timer");
  }

  private parseDuration(value: string): number | null {
    const match = /^(\d+(?:\.\d+)?)\s*([smh])$/i.exec(value.trim());
    if (!match) return null;
    const units: Record<string, number> = { s: 1, m: 60, h: 3600 };
    const multiplier = units[match[2].toLowerCase()];
    const seconds = Number(match[1]) * (multiplier ?? 0);
    // Browser timers cannot represent delays above a signed 32-bit millisecond value.
    return Number.isFinite(seconds) && seconds > 0 && seconds * 1000 <= 2147483647 ? seconds : null;
  }

  private formatDuration(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = Number((totalSeconds % 60).toFixed(3));
    const parts: string[] = [];
    if (hours) parts.push(hours + (hours === 1 ? ' hour' : ' hours'));
    if (minutes) parts.push(minutes + (minutes === 1 ? ' minute' : ' minutes'));
    if (seconds) parts.push(seconds + (seconds === 1 ? ' second' : ' seconds'));
    return parts.join(' ');
  }

  private clearTaskTimer(): void {
    if (this.taskTimer !== undefined) clearTimeout(this.taskTimer);
    this.taskTimer = undefined;
  }
}
