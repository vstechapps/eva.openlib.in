import { Component } from '@angular/core';
import { Plan, PLANS } from '../../services/executors/plans.const';

@Component({
  selector: 'app-plans',
  imports: [],
  templateUrl: './plans.html',
  styleUrl: './plans.css',
})
export class Plans {
  readonly plans: readonly Plan[] = PLANS;
  selectedPlanId: string | null = null;

  togglePlan(id: string): void {
    this.selectedPlanId = this.selectedPlanId === id ? null : id;
  }

  formatDuration(duration: string): string {
    const match = /^(\d+(?:\.\d+)?)\s*([smh])$/i.exec(duration.trim());
    if (!match) return duration;
    const amount = Number(match[1]);
    const unit = ({ s: 'second', m: 'minute', h: 'hour' } as Record<string, string>)[match[2].toLowerCase()];
    return amount + ' ' + unit + (amount === 1 ? '' : 's');
  }
}
