import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHAT_MIN_PX, CHAT_DEFAULT_PX, CHAT_EDIT_PX, clampChat, dockedWidth, plannedWidth } from './chat-layout';

describe('docking the chat', () => {
  it('takes 37% of the shell, never under the minimum, and can be kept', () => {
    expect(dockedWidth(1440)).toBe(533);
    expect(dockedWidth(500)).toBe(CHAT_MIN_PX);
    expect(clampChat(dockedWidth(2560))).toBe(947);
  });

  it('opens a new project at the same share, but keeps a width set by the plan', () => {
    expect(plannedWidth(CHAT_DEFAULT_PX, 1440)).toBe(533);
    expect(plannedWidth(CHAT_EDIT_PX, 1440)).toBe(CHAT_EDIT_PX);
    expect(plannedWidth(700, 1440)).toBe(700);
  });
});

describe('the Feego menu', () => {
  const css = readFileSync(new URL('./chat-layout.css', import.meta.url), 'utf8');
  const rule = (selector: string) => css.slice(css.indexOf(`${selector} {`)).split('}')[0];

  it('opens over the chat without taking room in it', () => {
    expect(rule('.shell.chat-layout .fm-anchor')).toContain('height: 0');
    expect(rule('.shell.chat-layout .fm-anchor')).toContain('position: absolute');
    expect(rule('.shell.chat-layout .fm-anchor > .fmenu')).toContain('position: absolute');
  });
});
