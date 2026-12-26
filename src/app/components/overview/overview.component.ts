import { Component, EventEmitter, Input, Output } from '@angular/core';
import { DashboardRoutine, DashboardTask } from '../../models/dashboard.models';

@Component({
  selector: 'app-overview',
  standalone: true,
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.css',
})
export class OverviewComponent {
  @Input() tasks: DashboardTask[] = [];
  @Input() routines: DashboardRoutine[] = [];
  @Input() activeRoutineId: string | null = null;
  @Output() taskToggled = new EventEmitter<DashboardTask>();
  @Output() routineToggled = new EventEmitter<string>();
}
