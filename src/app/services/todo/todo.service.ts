import { Injectable, signal } from '@angular/core';
import { isCalendarDate, localDate, TodoCommand, TodoItem } from './todo.model';

@Injectable({ providedIn: 'root' })
export class TodoService {
  private readonly items = signal<TodoItem[]>([]);
  readonly todos = this.items.asReadonly();
  private initialization?: Promise<void>;
  private pending: Promise<unknown> = Promise.resolve();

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
    const items: TodoItem[] = [];
    let lastDoc: unknown = null;
    let hasMore = true;
    while (hasMore) {
      const page = await Firebase.read('todo', { size: 100, lastDoc });
      for (const item of page.data) {
        if (!item['deleted'] && typeof item['name'] === 'string' &&
            typeof item['date'] === 'string' && isCalendarDate(item['date'])) {
          items.push({ id: item.id, name: item['name'], date: item['date'] });
        }
      }
      hasMore = page.hasMore;
      if (hasMore && !page.lastDoc) throw new Error('Unable to load the next todo page.');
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
    await Firebase.write('todo', id, { name, date, deleted: false });
    await this.readAll();
  }

  remove(id: string): Promise<void> {
    return this.enqueue(() => this.removeItem(id));
  }

  private async removeItem(id: string): Promise<void> {
    // Firebase.write merges fields, so retain a deletion marker.
    await Firebase.write('todo', id, { deleted: true });
    await this.readAll();
  }

  execute(command: TodoCommand): Promise<string> {
    return this.enqueue(async () => {
      if (command.action === 'invalid') return command.message;
      await this.readAll();
      if (command.action === 'add') {
        await this.addItem(command.name, command.date);
        return `Added ${command.name} for ${command.date}.`;
      }
      if (command.action === 'delete') {
        const matches = this.items().filter(item =>
          item.name.toLowerCase() === command.name.toLowerCase() &&
          (!command.date || item.date === command.date));
        if (!matches.length) return `No todo named ${command.name} was found.`;
        if (matches.length > 1) return 'There are multiple matching todos. Please include the date.';
        await this.removeItem(matches[0].id);
        return `Deleted ${matches[0].name}.`;
      }
      const upcoming = this.items().filter(item => item.date >= localDate());
      return upcoming.length
        ? 'Upcoming todos. ' + upcoming.map(item => `${item.name} on ${item.date}`).join('. ')
        : 'You have no upcoming todos.';
    });
  }
}
