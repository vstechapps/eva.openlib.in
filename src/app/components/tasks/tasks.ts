import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { isCalendarDate, localDate, TaskItem } from '../../services/tasks/tasks.model';
import { TasksService } from '../../services/tasks/tasks.service';

@Component({
  selector: 'app-tasks',
  imports: [FormsModule],
  templateUrl: './tasks.html',
  styleUrl: './tasks.css',
})
export class Tasks implements OnInit {
  name = '';
  date = localDate();
  showPast = false;
  busy = false;
  message = '';
  error = '';

  constructor(readonly taskService: TasksService) {}

  ngOnInit(): void {
    void this.load();
  }

  get visibleTasks(): TaskItem[] {
    const today = localDate();
    return this.taskService.tasks().filter(item => this.showPast || item.date >= today);
  }

  formatDate(value: string): string {
    const [year, month, day] = value.split('-').map(Number);
    return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
      .format(new Date(year, month - 1, day));
  }

  async load(): Promise<void> {
    await this.run(() => this.taskService.load());
  }

  async add(): Promise<void> {
    if (!this.name.trim() || !isCalendarDate(this.date)) {
      this.error = 'Enter a name and valid date.';
      return;
    }
    await this.run(async () => {
      await this.taskService.add(this.name, this.date);
      this.name = '';
      this.date = localDate();
      this.message = 'Tasks added.';
    });
  }

  async remove(item: TaskItem): Promise<void> {
    await this.run(async () => {
      await this.taskService.remove(item.id);
      this.message = 'Tasks deleted.';
    });
  }

  private async run(operation: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.message = '';
    try {
      await operation();
    } catch (error) {
      console.error('Tasks operation failed:', error);
      this.error = 'Could not access tasks. Please try again.';
    } finally {
      this.busy = false;
    }
  }
}
