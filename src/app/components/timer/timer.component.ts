import { Component, EventEmitter, OnDestroy, Output } from '@angular/core';
import { FirebaseEvent, FirebaseListener } from '../../services/firebase.listener';
import { Subscription } from 'rxjs';
import { EvaEngine } from '../../services/eva.engine';
import { PlanExecutor } from '../../services/executors/plan.executor.service';

type TimerMode = 'countdown' | 'stopwatch';

@Component({
  selector: 'timer',
  standalone: true,
  templateUrl: './timer.component.html',
  styleUrl: './timer.component.css'
})
export class TimerComponent implements OnDestroy {
  readonly MAX_DURATION = 300;
  readonly ANNOUNCEMENT_INTERVAL_SECONDS = 30;
  @Output() completed = new EventEmitter<void>();

  isRunning = false;
  isComplete = false;
  mode: TimerMode = 'countdown';
  remainingSeconds = 0;
  elapsedSeconds = 0;

  private intervalId?: ReturnType<typeof setInterval>;
  private endTime = 0;
  private startTime = 0;
  private durationSeconds = 0;
  private nextAnnouncementSeconds = this.ANNOUNCEMENT_INTERVAL_SECONDS;
  private readonly eventSubscription: Subscription;

  constructor(private readonly firebaseListener: FirebaseListener, readonly evaEngine:EvaEngine,public planExecutor:PlanExecutor) {
    this.eventSubscription = this.firebaseListener.events$.subscribe((event) => {
      this.handleFirebaseEvent(event);
    });
  }

  ngOnDestroy(): void {
    this.stopInterval();
    this.eventSubscription.unsubscribe();
  }

  get displaySeconds(): number {
    return this.mode === 'countdown' ? this.remainingSeconds : this.elapsedSeconds;
  }

  get minutes(): string {
    return Math.floor(this.displaySeconds / 60).toString().padStart(2, '0');
  }

  get seconds(): string {
    return (this.displaySeconds % 60).toString().padStart(2, '0');
  }

  get ariaLabel(): string {
    if (this.isComplete) {
      return 'Time completed';
    }

    const qualifier = this.mode === 'countdown' ? 'remaining' : 'elapsed';
    return `${this.minutes} minutes ${this.seconds} seconds ${qualifier}`;
  }

  private handleFirebaseEvent(event: FirebaseEvent): void {
    if (event.type !== 'TIMER' || typeof event.data !== 'object' || event.data === null) {
      return;
    }

    if (event.data.action === 'start') {
      const duration = event.data.duration;
      if (duration === undefined || duration === null) {
        this.evaEngine.speak('Timer started');
        this.start();
        return;
      }

      const durationSeconds = this.parseDuration(duration);
      if (durationSeconds === null) {
        this.evaEngine.speak('Invalid duration specified for timer.');
        console.error('Ignoring TIMER start event with an invalid duration.');
        return;
      }
      this.evaEngine.speak(`Timer started for ${this.formatDuration(durationSeconds)}`);
      this.start(durationSeconds);
    } else if (event.data.action === 'stop') {
      let message = "Timer stopped";
      if(this.displaySeconds>0){
        message += " at " + this.formatDuration(this.displaySeconds);
      }
      this.evaEngine.speak(message);
      
      this.stopInterval();
      this.isRunning = false;
      this.isComplete = false;
    }
  }

  private start(durationSeconds?: number): void {
    this.stopInterval();
    this.isRunning = true;
    this.isComplete = false;
    this.nextAnnouncementSeconds = this.ANNOUNCEMENT_INTERVAL_SECONDS;

    if (durationSeconds === undefined) {
      this.mode = 'stopwatch';
      this.elapsedSeconds = 0;
      this.startTime = Date.now();
    } else {
      this.mode = 'countdown';
      this.remainingSeconds = durationSeconds;
      this.durationSeconds = durationSeconds;
      this.endTime = Date.now() + durationSeconds * 1000;

      if (durationSeconds === 0) {
        this.complete();
        return;
      }
    }

    this.intervalId = setInterval(() => this.update(), 250);
  }

  private update(): void {
    if (this.mode === 'stopwatch') {
      this.elapsedSeconds = Math.min(
        this.MAX_DURATION,
        Math.floor((Date.now() - this.startTime) / 1000)
      );
      this.announceElapsedMilestones(this.elapsedSeconds);

      if (this.elapsedSeconds >= this.MAX_DURATION) {
        this.complete();
      }
      return;
    }

    const remainingMilliseconds = Math.max(0, this.endTime - Date.now());
    this.remainingSeconds = Math.ceil(remainingMilliseconds / 1000);
    this.announceElapsedMilestones(this.durationSeconds - this.remainingSeconds);

    if (remainingMilliseconds === 0) {
      this.complete();
    }
  }

  private announceElapsedMilestones(elapsedSeconds: number): void {
    while (elapsedSeconds >= this.nextAnnouncementSeconds) {
      this.evaEngine.speak(`Completed ${this.formatDuration(this.nextAnnouncementSeconds)}`);
      this.nextAnnouncementSeconds += this.ANNOUNCEMENT_INTERVAL_SECONDS;
    }
  }

  private formatDuration(totalSeconds: number): string {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const parts: string[] = [];

    if (minutes > 0) {
      parts.push(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`);
    }
    if (seconds > 0) {
      parts.push(`${seconds} ${seconds === 1 ? 'second' : 'seconds'}`);
    }

    return parts.join(' ');
  }

  private complete(): void {
    this.isComplete = true;
    this.stopInterval();
    this.completed.emit();
  }

  private stopInterval(): void {
    if (this.intervalId !== undefined) {
      clearInterval(this.intervalId);
      this.intervalId = undefined;
    }
  }

  private parseDuration(value: unknown): number | null {
    if (typeof value === 'number') {
      return Number.isFinite(value) && value >= 0 ? Math.ceil(value) : null;
    }

    if (typeof value !== 'string') {
      return null;
    }

    const match = value.trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(s|m)$/);
    if (!match) {
      return null;
    }

    const amount = Number(match[1]);
    if (!Number.isFinite(amount)) {
      return null;
    }

    return Math.ceil(amount * (match[2] === 'm' ? 60 : 1));
  }
}
