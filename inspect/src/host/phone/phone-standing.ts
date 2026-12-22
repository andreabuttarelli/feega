export enum PhoneSet {
  Chats = 'chats',
  Editor = 'editor'
}

const SAYS: Record<PhoneSet, string[]> = {
  [PhoneSet.Chats]: ['ai-list', 'ai-open', 'ai-send', 'ai-cancel', 'ai-queue-remove', 'ai-answer', 'proposals-list', 'proposal-accept', 'proposal-discard', 'agent-run-approve', 'agent-run-reject', 'ai-retry', 'setting', 'settings-ask', 'ai-queue-edit', 'files-find', 'boards', 'import-list', 'import-session', 'ai-rename', 'ai-delete'],
  [PhoneSet.Editor]: []
};

const HEARS: Record<PhoneSet, string[]> = {
  [PhoneSet.Chats]: ['ai-chats', 'ai-chat', 'ai-event', 'ai-state', 'ai-queue', 'ai-agents', 'proposals', 'agent-runs', 'settings', 'subagents', 'files-found', 'boards-reply', 'import-sessions', 'import-result'],
  [PhoneSet.Editor]: []
};

export const GRANTED: PhoneSet[] = [PhoneSet.Chats];

const allowed = (table: Record<PhoneSet, string[]>, kind: unknown): boolean => typeof kind === 'string' && GRANTED.some((set) => table[set].includes(kind));

export const phoneMaySay = (kind: unknown): boolean => allowed(SAYS, kind);

export const phoneMayHear = (kind: unknown): boolean => allowed(HEARS, kind);
