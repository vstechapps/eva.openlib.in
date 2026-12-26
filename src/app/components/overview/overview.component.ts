import { Component, Input } from '@angular/core';
import type { DashboardGoal, DashboardRoutine, DashboardTask } from '../../models/dashboard.models';

@Component({
  selector: 'app-overview',
  standalone: true,
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.css',
})
export class OverviewComponent {
  @Input() section = 'Tasks';
  @Input() tasks: DashboardTask[] = [];
  @Input() routines: DashboardRoutine[] = [];
  @Input() goals: DashboardGoal[] = [];
}
