import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { isCalendarDate, localDate, TodoItem } from '../../services/todo/todo.model';
import { TodoService } from '../../services/todo/todo.service';

@Component({
  selector: 'app-todo',
  imports: [FormsModule],
  templateUrl: './todo.html',
  styleUrl: './todo.css',
})
export class Todo implements OnInit {
  name = '';
  date = localDate();
  showPast = false;
  busy = false;
  message = '';
  error = '';

  constructor(readonly todoService: TodoService) {}

  ngOnInit(): void {
    void this.load();
  }

  get visibleTodos(): TodoItem[] {
    const today = localDate();
    return this.todoService.todos().filter(item => this.showPast || item.date >= today);
  }

  formatDate(value: string): string {
    const [year, month, day] = value.split('-').map(Number);
    return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
      .format(new Date(year, month - 1, day));
  }

  async load(): Promise<void> {
    await this.run(() => this.todoService.load());
  }

  async add(): Promise<void> {
    if (!this.name.trim() || !isCalendarDate(this.date)) {
      this.error = 'Enter a name and valid date.';
      return;
    }
    await this.run(async () => {
      await this.todoService.add(this.name, this.date);
      this.name = '';
      this.date = localDate();
      this.message = 'Todo added.';
    });
  }

  async remove(item: TodoItem): Promise<void> {
    await this.run(async () => {
      await this.todoService.remove(item.id);
      this.message = 'Todo deleted.';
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
      console.error('Todo operation failed:', error);
      this.error = 'Could not access todos. Please try again.';
    } finally {
      this.busy = false;
    }
  }
}
