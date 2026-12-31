import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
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
  loaded = false;
  confirmingId: string | null = null;
  confirmingAction: 'delete' | 'complete' = 'delete';
  message = '';
  error = '';

  @ViewChild('taskNameInput') private taskNameInput?: ElementRef<HTMLInputElement>;

  constructor(readonly taskService: TasksService) {}

  ngOnInit(): void {
    void this.load();
  }

  get visibleTasks(): TaskItem[] {
    const today = localDate();
    return this.taskService.tasks().filter(item => this.showPast || (!item.completed && item.date >= today));
  }

  get taskGroups(): { date: string; label: string; tasks: TaskItem[] }[] {
    const groups = new Map<string, TaskItem[]>();
    for (const task of this.visibleTasks) {
      const tasks = groups.get(task.date) ?? [];
      tasks.push(task);
      groups.set(task.date, tasks);
    }
    return Array.from(groups, ([date, tasks]) => ({ date, label: this.dayLabel(date), tasks }));
  }

  private dayLabel(date: string): string {
    const today = new Date();
    if (date === localDate(today)) return 'Today';
    today.setDate(today.getDate() + 1);
    if (date === localDate(today)) return 'Tomorrow';
    return this.formatDate(date);
  }

  formatDate(value: string): string {
    const [year, month, day] = value.split('-').map(Number);
    return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
      .format(new Date(year, month - 1, day));
  }

  async load(): Promise<void> {
    await this.run(async () => {
      await this.taskService.load();
      this.loaded = true;
    });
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
      this.message = 'Task added.';
      this.taskNameInput?.nativeElement.focus();
    });
  }

  async remove(item: TaskItem): Promise<void> {
    await this.run(async () => {
      await this.taskService.remove(item.id);
      this.confirmingId = null;
      this.message = 'Task deleted.';
    });
  }

  ask(item: TaskItem, action: 'delete' | 'complete'): void {
    this.confirmingId = item.id;
    this.confirmingAction = action;
  }

  async complete(item: TaskItem): Promise<void> {
    await this.run(async () => {
      await this.taskService.complete(item.id);
      this.confirmingId = null;
      this.message = 'Task marked as complete.';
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
