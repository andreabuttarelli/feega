import { describe, expect, it } from 'vitest';
import { CHAT_MIN_PX, clampChat, dockedWidth } from './chat-layout';

describe('docking the chat', () => {
  it('takes 47% of the shell, never under the minimum, and can be kept', () => {
    expect(dockedWidth(1440)).toBe(677);
    expect(dockedWidth(500)).toBe(CHAT_MIN_PX);
    expect(clampChat(dockedWidth(2560))).toBe(1203);
  });
});
