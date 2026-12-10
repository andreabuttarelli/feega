import { describe, expect, it } from 'vitest';
import { NoticeKind, closeNotice, openNotices, peekOf, type NoticeState } from './notice-stack';

const WHATS_NEW = { version: '0.3.0', highlights: ['a'], url: 'https://x' };
const BOTH: NoticeState = { whatsNew: null, update: '0.4.0', askEmail: true, devStop: null, closed: new Set() };

describe('notice stack', () => {
  it('lists the version notice first and the email ask behind it', () => {
    expect(openNotices(BOTH)).toEqual([NoticeKind.Update, NoticeKind.Email]);
  });

  it('puts what is new between them', () => {
    expect(openNotices({ ...BOTH, whatsNew: WHATS_NEW })).toEqual([NoticeKind.Update, NoticeKind.WhatsNew, NoticeKind.Email]);
  });

  it('skips notices with nothing to say', () => {
    expect(openNotices({ whatsNew: null, update: null, askEmail: false, devStop: null, closed: new Set() })).toEqual([]);
  });

  it('puts a stopped dev server in front of everything', () => {
    const devStop = { headline: 'Dev server stopped', detail: 'x', output: '', action: null };

    expect(openNotices({ ...BOTH, devStop })).toEqual([NoticeKind.DevServer, NoticeKind.Update, NoticeKind.Email]);
  });

  it('drops a closed notice and reveals the next', () => {
    const closed = closeNotice(BOTH.closed, NoticeKind.Update);

    expect(openNotices({ ...BOTH, closed })).toEqual([NoticeKind.Email]);
  });

  it('does not mutate the set it closes from', () => {
    closeNotice(BOTH.closed, NoticeKind.Update);

    expect(BOTH.closed.size).toBe(0);
  });

  it('shows every card behind the front one a few pixels lower and smaller', () => {
    expect(peekOf(0)).toEqual({ y: 0, scale: 1 });
    expect(peekOf(1).y).toBeGreaterThan(0);
    expect(peekOf(1).scale).toBeLessThan(1);
    expect(peekOf(2).y).toBeGreaterThan(peekOf(1).y);
  });
});
