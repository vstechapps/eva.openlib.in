export type OverflowPolicy = 'drop-newest' | 'drop-oldest';
export type QueuedTask<T = unknown> = () => Promise<T> | T;

export interface SequentialEventQueueOptions {
  /** Max number of pending events allowed in the queue */
  maxLimit?: number;
  /** Polling interval in milliseconds */
  intervalMs?: number;
  /** State guard checked before popping and running the next task */
  canRun?: () => boolean;
  /** How to handle enqueue() when queue.length >= maxLimit */
  overflowPolicy?: OverflowPolicy;
  /** Optional hook for task errors */
  onError?: (error: unknown) => void;
}

export class SequentialEventQueue {
  private queue: Array<{
    task: QueuedTask<any>;
    resolve: (value: any) => void;
    reject: (reason?: unknown) => void;
  }> = [];

  private readonly maxLimit: number;
  private readonly intervalMs: number;
  private readonly canRun: () => boolean;
  private readonly overflowPolicy: OverflowPolicy;
  private readonly onError?: (error: unknown) => void;

  private isProcessing = false;
  private timerId: ReturnType<typeof setInterval> | null = null;

  constructor(options: SequentialEventQueueOptions = {}) {
    this.maxLimit = options.maxLimit ?? 10;
    this.intervalMs = options.intervalMs ?? 100;
    this.canRun = options.canRun ?? (() => true);
    this.overflowPolicy = options.overflowPolicy ?? 'drop-newest';
    this.onError = options.onError;
  }

  get size(): number {
    return this.queue.length;
  }

  get isRunning(): boolean {
    return this.timerId !== null;
  }

  /**
   * Enqueue a sync or async task and await its completion.
   * Rejects with QueueOverflowError if dropped under 'drop-newest'.
   */
  enqueue<T>(task: QueuedTask<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (this.queue.length >= this.maxLimit) {
        if (this.overflowPolicy === 'drop-oldest') {
          const dropped = this.queue.shift();
          dropped?.reject(new Error('Dropped from queue due to drop-oldest overflow'));
        } else {
          reject(new Error(`Queue capacity (${this.maxLimit}) exceeded`));
          return;
        }
      }

      this.queue.push({ task, resolve, reject });
    });
  }

  /** Start the polling pipe (e.g. every 100ms) */
  start(): void {
    if (this.timerId !== null) return;
    this.timerId = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
  }

  /** Stop the polling pipe without clearing pending tasks */
  stop(): void {
    if (this.timerId === null) return;
    clearInterval(this.timerId);
    this.timerId = null;
  }

  /** Clear pending tasks and reject their promises */
  clear(reason = 'Queue cleared'): void {
    const pending = this.queue.splice(0, this.queue.length);
    for (const item of pending) {
      item.reject(new Error(reason));
    }
  }

  /** Single pipe evaluation */
  async tick(): Promise<void> {
    if (this.isProcessing) return;
    if (this.queue.length === 0) return;
    if (!this.canRun()) return;

    const entry = this.queue.shift();
    if (!entry) return;

    this.isProcessing = true;

    try {
      const result = await entry.task();
      entry.resolve(result);
    } catch (err) {
      this.onError?.(err);
      entry.reject(err);
    } finally {
      this.isProcessing = false;
    }
  }
}