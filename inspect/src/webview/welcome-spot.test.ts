import { describe, expect, it } from 'vitest';
import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { Phase } from '../welcome/welcome';
import { welcomeDismissed, welcomeUp } from './welcome-spot';

const newcomer = { chatLayout: true, phase: Phase.New, prefsHeard: true, defs: [{ slug: QUICK_ASK_SLUG }], windows: [] };

describe('a new person in the chat layout', () => {
  it('sees the welcome in the lead chat, with or without an app in the folder', () => {
    expect(welcomeUp({ slug: QUICK_ASK_SLUG, chatLayout: true, atHome: false, pagesShown: true })).toBe(true);
    expect(welcomeUp({ slug: QUICK_ASK_SLUG, chatLayout: true, atHome: false, pagesShown: false })).toBe(true);
  });

  it('does not lose it for having no chat window, which the column never has to open', () => {
    expect(welcomeDismissed(newcomer)).toBe(false);
  });

  it('still loses it in the window layout once the lead window is closed', () => {
    expect(welcomeDismissed({ ...newcomer, chatLayout: false })).toBe(true);
  });

  it('waits for a project and stays out of the home', () => {
    expect(welcomeUp({ slug: QUICK_ASK_SLUG, chatLayout: true, atHome: true, pagesShown: true })).toBe(false);
  });
});
