import { afterEach, describe, expect, it } from 'vitest';
import { inChatLayout } from './chat-layout';

afterEach(() => {
  delete document.documentElement.dataset.layout;
});

describe('first render layout', () => {
  it('starts in the chat layout from the page, with no message received', () => {
    document.documentElement.dataset.layout = 'chat';
    expect(inChatLayout(null)).toBe(true);
  });

  it('starts classic when the page says classic', () => {
    document.documentElement.dataset.layout = 'classic';
    expect(inChatLayout(null)).toBe(false);
  });
});
