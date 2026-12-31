import { Injectable, signal } from '@angular/core';
import { isCalendarDate, TaskCommand, TaskItem } from './tasks.model';

@Injectable({ providedIn: 'root' })
export class TasksService {
  private readonly items = signal<TaskItem[]>([]);
  readonly tasks = this.items.asReadonly();
  private initialization?: Promise<void>;
  private pending: Promise<unknown> = Promise.resolve();
  private pendingCompletion: string | null = null;

  get awaitingCompletion(): boolean { return this.pendingCompletion !== null; }

  initialize(): Promise<void> {
    return this.initialization ??= Firebase.init();
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.pending.then(async () => {
      await this.initialize();
      return operation();
    });
    this.pending = result.catch(() => undefined);
    return result;
  }

  private async readAll(): Promise<void> {
    const items: TaskItem[] = [];
    let lastDoc: unknown = null;
    let hasMore = true;
    while (hasMore) {
      const page = await Firebase.read('tasks', { size: 100, lastDoc });
      for (const item of page.data) {
        if (!item['deleted'] && typeof item['name'] === 'string' &&
            typeof item['date'] === 'string' && isCalendarDate(item['date'])) {
          items.push({ id: item.id, name: item['name'], date: item['date'], completed: item['completed'] === true });
        }
      }
      hasMore = page.hasMore;
      if (hasMore && !page.lastDoc) throw new Error('Unable to load the next task page.');
      lastDoc = page.lastDoc;
    }
    this.items.set(items.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)));
  }

  load(): Promise<void> {
    return this.enqueue(() => this.readAll());
  }

  add(name: string, date: string): Promise<void> {
    return this.enqueue(() => this.addItem(name, date));
  }

  private async addItem(name: string, date: string): Promise<void> {
    name = name.trim();
    if (!name || !isCalendarDate(date)) throw new Error('Enter a name and valid date.');
    const id = crypto.randomUUID();
    await Firebase.write('tasks', id, { name, date, deleted: false, completed: false });
    await this.readAll();
  }

  remove(id: string): Promise<void> {
    return this.enqueue(() => this.removeItem(id));
  }

  private async removeItem(id: string): Promise<void> {
    // Firebase.write merges fields, so retain a deletion marker.
    await Firebase.write('tasks', id, { deleted: true });
    await this.readAll();
  }

  complete(id: string): Promise<void> {
    return this.enqueue(() => this.completeItem(id));
  }

  private async completeItem(id: string): Promise<void> {
    await Firebase.write('tasks', id, { completed: true });
    await this.readAll();
  }

  confirmCompletion(confirmed: boolean): Promise<string> {
    return this.enqueue(async () => {
      const id = this.pendingCompletion;
      this.pendingCompletion = null;
      if (!id) return 'There is no task to confirm.';
      if (!confirmed) return 'Task completion cancelled.';
      await this.readAll();
      const task = this.items().find(item => item.id === id);
      if (!task) return 'That task was not found.';
      if (task.completed) return `${task.name} is already complete.`;
      await this.completeItem(id);
      return `Marked ${task.name} as complete.`;
    });
  }

  execute(command: TaskCommand): Promise<string> {
    return this.enqueue(async () => {
      this.pendingCompletion = null;
      if (command.action === 'invalid') return command.message;
      await this.readAll();
      if (command.action === 'add') {
        await this.addItem(command.name, command.date);
        return `Added ${command.name} for ${command.date}.`;
      }
      if (command.action === 'delete' || command.action === 'complete') {
        const matches = this.items().filter(item =>
          item.name.toLowerCase() === command.name.toLowerCase() &&
          (!command.date || item.date === command.date));
        if (!matches.length) return `No task named ${command.name} was found.`;
        if (matches.length > 1) return 'There are multiple matching tasks. Please include the date.';
        if (command.action === 'complete') {
          if (matches[0].completed) return `${matches[0].name} is already complete.`;
          this.pendingCompletion = matches[0].id;
          return `Mark ${matches[0].name} as complete? Please say yes or no.`;
        }
        await this.removeItem(matches[0].id);
        return `Deleted ${matches[0].name}.`;
      }
      const tasks = this.items().filter(item => !item.completed);
      return tasks.length
        ? 'Your tasks. ' + tasks.map(item => `${item.name} on ${item.date}`).join('. ')
        : 'You have no incomplete tasks.';
    });
  }
}
