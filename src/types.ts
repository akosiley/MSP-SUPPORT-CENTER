export type ShiftMode = 'Queue Scan' | 'On Call' | 'Ticket Work' | 'Break' | 'Lunch';

export interface ActiveSession {
  mode: ShiftMode;
  startTime: string; // ISO string
}

export interface TimeLogEntry {
  id: string;
  mode: ShiftMode;
  startTime: string; // ISO string
  endTime: string; // ISO string
  durationMs: number;
}

export interface SavedCallNote {
  id: string;
  createdAt: string; // ISO string
  callStartedAt: string | null; // ISO string
  callDurationMs: number;
  rawNotes: string;
  draftedNote: string;
}

export type PlaybookActionType = 'Resolve' | 'Escalate' | 'Loop In Person';

export interface PlaybookItem {
  id: string;
  issueKeywords: string;
  toolSystem: string;
  steps: string;
  actionType: PlaybookActionType;
  updatedAt: string; // ISO string
}

export interface DirectoryEntry {
  id: string;
  name: string;
  number: string;
  department: string;
  notes?: string;
}

export interface ToolBookmark {
  id: string;
  title: string;
  url: string;
  isCore: boolean;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'error';
}
