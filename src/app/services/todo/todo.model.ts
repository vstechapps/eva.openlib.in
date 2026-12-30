export interface TodoItem {
  id: string;
  name: string;
  /** Local calendar date in YYYY-MM-DD format. */
  date: string;
}

export function localDate(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export type TodoCommand =
  | { action: 'add'; name: string; date: string }
  | { action: 'delete'; name: string; date?: string }
  | { action: 'list' }
  | { action: 'invalid'; message: string };

/** Recognizes explicit todo commands and common spoken date suffixes. */
export function parseTodoCommand(text: string, now = new Date()): TodoCommand | null {
  const input = text.trim().replace(/[.!?]+$/, '').trim();
  if (/^(?:list|show|read)(?:\s+my)?\s+(?:to[ -]?dos?|tasks?)$/i.test(input)) return { action: 'list' };
  const match = /^(add|create|delete|remove)\s+(?:a\s+|the\s+|my\s+)?(?:to[ -]?do|task)(?:\s+(.+))?$/i.exec(input);
  if (!match) return null;
  const action = /^(add|create)$/i.test(match[1]) ? 'add' : 'delete';
  let name = (match[2] ?? '').replace(/^(?:called|named)\s+/i, '').trim();
  let date: string | undefined;
  const suffix = /\s+(?:on\s+)?(today|tomorrow|\d{4}-\d{2}-\d{2}|(?:next\s+)?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday))$/i.exec(name);
  if (suffix) {
    const token = suffix[1].toLowerCase();
    name = name.slice(0, suffix.index).trim();
    if (token === 'today' || token === 'tomorrow') {
      const day = new Date(now);
      if (token === 'tomorrow') day.setDate(day.getDate() + 1);
      date = localDate(day);
    } else if (/^\d/.test(token)) {
      if (!isCalendarDate(token)) return { action: 'invalid', message: 'That date is not valid.' };
      date = token;
    } else {
      const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      const day = new Date(now);
      const target = weekdays.indexOf(token.replace(/^next\s+/, ''));
      const distance = (target - day.getDay() + 7) % 7 || 7;
      day.setDate(day.getDate() + distance);
      date = localDate(day);
    }
  }
  if (!name) return { action: 'invalid', message: 'Please provide a todo name.' };
  if (action === 'add') {
    if (!date) return { action: 'invalid', message: 'Please include a date, such as today or tomorrow.' };
    return { action, name, date };
  }
  return { action, name, date };
}
