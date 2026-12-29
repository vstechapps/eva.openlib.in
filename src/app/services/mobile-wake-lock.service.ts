import { DOCUMENT } from '@angular/common';
import { Inject, Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type WakeLockState = 'inactive' | 'requesting' | 'active' | 'paused' | 'unsupported' | 'error';

export interface WakeLockStatus {
  state: WakeLockState;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class MobileWakeLockService implements OnDestroy {
  private readonly statusSubject = new BehaviorSubject<WakeLockStatus>({
    state: 'inactive',
    message: '',
  });
  readonly status$ = this.statusSubject.asObservable();

  private shouldStayAwake = false;
  private sentinel?: WakeLockSentinel;
  private requestInFlight?: Promise<void>;

  constructor(@Inject(DOCUMENT) private readonly document: Document) {}

  async enable(): Promise<void> {
    if (this.shouldStayAwake) {
      await this.acquire();
      return;
    }

    this.shouldStayAwake = true;
    this.document.addEventListener('visibilitychange', this.handleVisibilityChange);
    await this.acquire();
  }

  async disable(): Promise<void> {
    this.shouldStayAwake = false;
    this.document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    try {
      await this.releaseCurrent();
      this.setStatus('inactive', '');
    } catch (error: unknown) {
      this.reportReleaseError(error);
    }
  }

  ngOnDestroy(): void {
    void this.disable();
  }

  private readonly handleVisibilityChange = (): void => {
    if (!this.shouldStayAwake) {
      return;
    }

    if (this.document.visibilityState === 'visible') {
      void this.acquire();
      return;
    }

    void this.releaseCurrent()
      .then(() => this.setStatus('paused', 'Screen wake lock pauses while EVA is not visible.'))
      .catch((error: unknown) => this.reportReleaseError(error));
  };

  private async acquire(): Promise<void> {
    if (!this.shouldStayAwake) {
      return;
    }

    const navigator = this.document.defaultView?.navigator;
    if (!navigator || !('wakeLock' in navigator)) {
      this.setStatus('unsupported', 'This browser does not support screen wake lock.');
      return;
    }

    if (this.document.visibilityState !== 'visible') {
      this.setStatus('paused', 'Screen wake lock pauses while EVA is not visible.');
      return;
    }

    if (this.sentinel && !this.sentinel.released) {
      this.setStatus('active', 'Screen wake lock is active.');
      return;
    }

    if (this.requestInFlight) {
      await this.requestInFlight;
      return;
    }

    this.setStatus('requesting', 'Requesting screen wake lock…');
    this.requestInFlight = this.requestLock(navigator.wakeLock);
    try {
      await this.requestInFlight;
    } finally {
      this.requestInFlight = undefined;
    }
  }

  private async requestLock(wakeLock: WakeLock): Promise<void> {
    try {
      const sentinel = await wakeLock.request('screen');
      if (!this.shouldStayAwake || this.document.visibilityState !== 'visible') {
        await sentinel.release();
        return;
      }

      this.sentinel = sentinel;
      sentinel.addEventListener('release', () => {
        if (this.sentinel === sentinel) {
          this.sentinel = undefined;
        }
        if (this.shouldStayAwake) {
          this.setStatus('paused', 'The browser released the screen wake lock.');
          if (this.document.visibilityState === 'visible') {
            void this.acquire();
          }
        }
      }, { once: true });
      this.setStatus('active', 'Screen wake lock is active.');
    } catch (error: unknown) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.setStatus('error', `Could not keep the screen awake.${detail}`);
      console.error('Screen wake lock request failed:', error);
    }
  }

  private async releaseCurrent(): Promise<void> {
    const sentinel = this.sentinel;
    this.sentinel = undefined;
    if (sentinel && !sentinel.released) {
      await sentinel.release();
    }
  }

  private setStatus(state: WakeLockState, message: string): void {
    this.statusSubject.next({ state, message });
  }

  private reportReleaseError(error: unknown): void {
    const detail = error instanceof Error ? ` ${error.message}` : '';
    this.setStatus('error', `Could not release the screen wake lock.${detail}`);
    console.error('Screen wake lock release failed:', error);
  }
}
