import { describe, expect, it } from 'vitest';
import { LEAVE_ANSWER_MS, Page, leaving } from './leave';

function rig() {
  const seen: string[] = [];
  const timers: { ms: number; run: () => void; live: boolean }[] = [];
  const control = leaving({
    ask: () => seen.push('ask'),
    leave: () => seen.push('leave'),
    after: (ms, run) => {
      const timer = { ms, run, live: true };
      timers.push(timer);

      return () => void (timer.live = false);
    }
  });
  const fire = () => timers.filter((timer) => timer.live).forEach((timer) => timer.run());

  return { seen, timers, control, fire };
}

describe('leaving the editor', () => {
  it('leaves straight away when the page is not ready', () => {
    const r = rig();

    r.control.press(Page.Other);

    expect(r.seen).toEqual(['leave']);
  });

  it('asks the editor first and waits when it is ready', () => {
    const r = rig();

    r.control.press(Page.Ready);

    expect(r.seen).toEqual(['ask']);
    expect(r.timers[0].ms).toBe(LEAVE_ANSWER_MS);
  });

  it('leaves as today when nothing answers in time', () => {
    const r = rig();
    r.control.press(Page.Ready);

    r.fire();

    expect(r.seen).toEqual(['ask', 'leave']);
  });

  it('waits without a limit once the editor says it is asking', () => {
    const r = rig();
    r.control.press(Page.Ready);

    r.control.asked();
    r.fire();

    expect(r.seen).toEqual(['ask']);
  });

  it('leaves when the editor says the person may go', () => {
    const r = rig();
    r.control.press(Page.Ready);
    r.control.asked();

    r.control.left();

    expect(r.seen).toEqual(['ask', 'leave']);
  });

  it('does not leave twice when the answer comes after leaving', () => {
    const r = rig();
    r.control.press(Page.Ready);
    r.control.left();

    r.fire();

    expect(r.seen).toEqual(['ask', 'leave']);
  });
});
