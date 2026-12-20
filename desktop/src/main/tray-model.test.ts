import { describe, expect, it } from 'vitest';
import { Act, trayMenuOf, type Ready } from './tray-model';

const ready = (id: string, line = 'Tightened the hero'): Ready => ({ id, agent: 'Designer', project: 'shop', route: '/pricing', line, dir: '/work/shop' });

const labels = (items: ReturnType<typeof trayMenuOf>): string[] => items.map((item) => item.label ?? '---');

describe('the tray menu', () => {
  it('is quiet when nothing happens: only settings and quit', () => {
    const menu = trayMenuOf({ running: null, ready: [], paused: false });

    expect(labels(menu)).toEqual(['Pause 1 hour', 'Pause until tomorrow', '---', 'Wake settings…', 'Quit Feega']);
  });

  it('shows the running agent and one line of what it does', () => {
    const menu = trayMenuOf({ running: { agent: 'Developer', line: 'new-commits on /' }, ready: [], paused: false });

    expect(menu.slice(0, 3).map((item) => item.label ?? '---')).toEqual(['Developer is working', 'new-commits on /', '---']);
    expect(menu[0].enabled).toBe(false);
  });

  it('lists each ready proposal with Open and Discard carrying its id and folder', () => {
    const [proposal] = trayMenuOf({ running: null, ready: [ready('abc')], paused: false });

    expect(proposal.label).toBe('Designer · shop: Tightened the hero');
    expect(proposal.items).toEqual([
      { label: 'Open', act: Act.Open, id: 'abc', dir: '/work/shop' },
      { label: 'Discard', act: Act.Discard, id: 'abc', dir: '/work/shop' }
    ]);
  });

  it('cuts a long line so the menu stays one line per proposal', () => {
    const [proposal] = trayMenuOf({ running: null, ready: [ready('abc', 'x'.repeat(200))], paused: false });

    expect(proposal.label!.length).toBeLessThanOrEqual(90);
  });

  it('offers Resume instead of the pauses while paused', () => {
    const menu = trayMenuOf({ running: null, ready: [], paused: true });

    expect(labels(menu)).toEqual(['Resume wakeups', '---', 'Wake settings…', 'Quit Feega']);
    expect(menu[0].act).toBe(Act.Resume);
  });
});
