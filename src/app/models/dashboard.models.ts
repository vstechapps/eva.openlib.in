export type MessageRole = 'assistant' | 'user';

export interface ChatMessage {
  role: MessageRole;
  content: string;
  time: string;
}

export interface DashboardTask {
  id: number;
  title: string;
  category: string;
  complete: boolean;
}

export interface DashboardRoutine {
  id: string;
  title: string;
  detail: string;
}

export interface DashboardGoal {
  id: string;
  title: string;
  detail: string;
  progress: number;
}
