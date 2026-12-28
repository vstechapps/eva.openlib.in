import { Component, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { WakeWordService, WakeWordStatus } from '../../services/wake-word.service';

@Component({
  selector: 'wake-word-training',
  standalone: true,
  templateUrl: './training.component.html',
  styleUrl: './training.component.css',
})
export class TrainingComponent implements OnDestroy {
  status: WakeWordStatus = {
    phase: 'loading',
    message: 'Preparing the training model…',
    wakeExamples: 0,
    noiseExamples: 0,
  };
  operationMessage = '';

  private readonly statusSubscription: Subscription;

  constructor(readonly wakeWordService: WakeWordService) {
    this.statusSubscription = this.wakeWordService.status$.subscribe((status) => {
      this.status = status;
    });
    void this.wakeWordService.prepareForTraining()
      .catch((error: unknown) => this.reportError('Could not prepare model training.', error));
  }

  ngOnDestroy(): void {
    this.statusSubscription.unsubscribe();
    void this.wakeWordService.stop();
  }

  get isBusy(): boolean {
    return this.status.phase === 'loading' ||
      this.status.phase === 'collecting' ||
      this.status.phase === 'training';
  }

  recordWakeWordSample(): void {
    void this.wakeWordService.collectExample('wake')
      .catch((error: unknown) => this.reportError('Wake-word sample recording failed.', error));
  }

  recordBackgroundSample(): void {
    void this.wakeWordService.collectExample('noise')
      .catch((error: unknown) => this.reportError('Background-noise sample recording failed.', error));
  }

  trainModel(): void {
    void this.wakeWordService.trainModel()
      .then(() => {
        this.operationMessage = 'Training complete. Export the model, place its files in public/assets/wake-word/, and reload the app to activate it.';
      })
      .catch((error: unknown) => this.reportError('Wake-word training failed.', error));
  }

  async exportModel(): Promise<void> {
    this.operationMessage = 'Preparing model downloads…';
    try {
      await this.wakeWordService.exportModel();
      this.operationMessage = 'Move the downloaded model JSON, weight shard(s), and metadata.json to public/assets/wake-word/. Rename the model JSON to model.json; keep shard filenames unchanged.';
    } catch (error: unknown) {
      this.reportError('Wake-word model export failed.', error);
    }
  }

  private reportError(context: string, error: unknown): void {
    const detail = error instanceof Error ? ` ${error.message}` : '';
    this.operationMessage = `${context}${detail}`;
    console.error(context, error);
  }
}
