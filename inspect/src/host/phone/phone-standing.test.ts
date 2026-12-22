import { describe, expect, it } from 'vitest';
import { phoneMayHear, phoneMaySay } from './phone-standing';

const CHAT_SCREENS_SAY = ['ai-list', 'ai-open', 'ai-send', 'ai-cancel', 'ai-queue-remove', 'ai-answer', 'ai-retry', 'settings-ask', 'setting', 'ai-queue-edit', 'files-find', 'boards', 'import-list', 'import-session', 'ai-rename', 'ai-delete'];
const CHAT_SCREENS_HEAR = ['ai-chats', 'ai-chat', 'ai-event', 'ai-state', 'ai-queue', 'settings', 'subagents', 'files-found', 'boards-reply', 'import-sessions', 'import-result'];

describe('what the phone chat screens may send and receive', () => {
  it.each(CHAT_SCREENS_SAY)('lets the phone say %s', (kind) => {
    expect(phoneMaySay(kind)).toBe(true);
  });

  it.each(CHAT_SCREENS_HEAR)('lets the phone hear %s', (kind) => {
    expect(phoneMayHear(kind)).toBe(true);
  });

  it('keeps the editor out of reach', () => {
    expect(phoneMaySay('write-file')).toBe(false);
    expect(phoneMaySay('import-text')).toBe(false);
  });
});
