import { describe, expect, it } from 'vitest';
import { webShell, WebPath, type WebPorts } from './shell';
import { StartAct } from '../home/start-screen';

const ports = (go: string[] = []): WebPorts => ({
  load: async () => ({ email: 'a@feega.app', projects: [{ id: 'p1', name: 'Northwind', at: '2026-12-27T10:00:00.000Z', sandbox: false, path: '/app/p/acme--northwind' }] }),
  go: (path) => void go.push(path)
});

describe('web shell', () => {
  it('has no desktop-only actions', () => {
    const { home } = webShell(ports());

    expect(home.pickFolder).toBeUndefined();
    expect(home.product).toBeUndefined();
    expect(home.checkUpdates).toBeUndefined();
    expect(home.signInAgent).toBeUndefined();
  });

  it('answers the home state and the rail from one load', async () => {
    const shell = webShell(ports());

    expect((await shell.home.state()).recents).toHaveLength(1);
    expect((await shell.desk.state()).projects[0]?.key).toBe('p1');
  });

  it('starts nothing until an engine is chosen, and Cloud only on its choice', () => {
    const went: string[] = [];
    const { home } = webShell(ports(went));

    expect(went).toEqual([]);
    home.chooseAgent(StartAct.Cloud);
    expect(went).toEqual([WebPath.Cloud]);
  });

  it('takes the kept message along to the engine page', () => {
    const went: string[] = [];
    const { home } = webShell(ports(went));

    home.chooseAgent(StartAct.Cloud, 'make my page faster');
    expect(went).toEqual([`${WebPath.Cloud}#draft=make%20my%20page%20faster`]);
  });

  it('opens a project at its page', async () => {
    const went: string[] = [];
    const { home } = webShell(ports(went));

    await home.open('p1', [], '');
    expect(went).toEqual(['/app/p/acme--northwind']);
  });
});
