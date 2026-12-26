import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ChatMessage, DashboardRoutine, DashboardTask } from '../../models/dashboard.models';

@Component({
  selector: 'app-overview',
  standalone: true,
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.css',
})
export class OverviewComponent {
  @Input() todayLabel = '';
  @Input() tasks: DashboardTask[] = [];
  @Input() routines: DashboardRoutine[] = [];
  @Input() messages: ChatMessage[] = [];
  @Input() searchQuery = '';
  @Input() activeRoutineId: string | null = null;
  @Output() taskToggled = new EventEmitter<DashboardTask>();
  @Output() routineToggled = new EventEmitter<string>();

  get recentMessages(): ChatMessage[] {
    return this.messages.slice(-3).reverse();
  }
}
