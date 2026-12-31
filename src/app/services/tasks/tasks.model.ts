export interface TaskItem {
  id: string;
  name: string;
  /** Local calendar date in YYYY-MM-DD format. */
  date: string;
  completed?: boolean;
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

export type TaskCommand =
  | { action: 'add'; name: string; date: string }
  | { action: 'delete'; name: string; date?: string }
  | { action: 'complete'; name: string; date?: string }
  | { action: 'list' }
  | { action: 'invalid'; message: string };

/** Recognizes explicit task commands and common spoken date suffixes. */
export function parseTaskCommand(text: string, now = new Date()): TaskCommand | null {
  const input = text.trim().replace(/[.!?]+$/, '').trim();
  if (/^(?:list|show|read)(?:\s+(?:all(?:\s+my)?|my))?\s+tasks?$/i.test(input)) return { action: 'list' };
  const complete = /^(?:complete|finish)\s+(?:(?:a|the|my)\s+)?task(?:\s+(.+))?$/i.exec(input);
  const mark = /^mark\s+(?:(?:a|the|my)\s+)?(?:task\s+)?(.+?)\s+(?:as\s+)?(?:complete|completed|done)(\s+.+)?$/i.exec(input);
  const match = /^(add|create|delete|remove)\s+(?:a\s+|the\s+|my\s+)?task(?:\s+(.+))?$/i.exec(input);
  if (!match && !complete && !mark) return null;
  const action = complete || mark ? 'complete' : /^(add|create)$/i.test(match![1]) ? 'add' : 'delete';
  let name = ((mark ? mark[1] + (mark[2] ?? '') : complete ? complete[1] : match![2]) ?? '')
    .replace(/^(?:called|named)\s+/i, '').trim();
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
  if (!name) return { action: 'invalid', message: 'Please provide a task name.' };
  if (action === 'add') {
    return { action, name, date: date ?? localDate(now) };
  }
  return { action, name, date };
}
