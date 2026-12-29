import { describe, expect, it } from 'vitest';
import { HostTransport, type HostLink } from './host';
import { Hub } from './hub';

type Wire = { kind: string; [key: string]: unknown };

const link = (replies: Record<string, Wire> = {}) => {
  const sent: Wire[] = [];
  const heard = new Set<(message: Wire) => void>();
  const port: HostLink = {
    send: (message) => {
      sent.push(message);
      const reply = replies[message.kind];
      reply && queueMicrotask(() => heard.forEach((each) => each(reply)));
    },
    listen: (handle) => (heard.add(handle), () => void heard.delete(handle)),
    closed: () => () => undefined
  };

  return { sent, port };
};

const look = { shape: 'ball', color: '#ff5100', face: 'happy' };

describe('the agent at the top of a phone chat', () => {
  it('saves a face on the computer of that chat', async () => {
    const { sent, port } = link({ 'feego-face-set': { kind: 'ai-chats', chats: [] } });
    const hub = new Hub([{ id: 'mac', label: 'Mac', transport: new HostTransport(port) }]);

    await hub.setFace('mac|c1', look);

    expect(sent).toContainEqual({ kind: 'feego-face-set', chat: 'c1', look });
  });

  it('lists and switches the routines of that computer', async () => {
    const row = { id: 'daily', name: 'Daily check', enabled: true, trigger: 'every day', agent: 'Feego', prompt: 'Look', model: 'default', next: null, runsToday: 0, runsPerDay: 3, needsHost: false, history: [], running: false };
    const { sent, port } = link({ 'routines-list': { kind: 'routines', routines: [row] }, 'routine-enable': { kind: 'routines', routines: [{ ...row, enabled: false }] } });
    const hub = new Hub([{ id: 'mac', label: 'Mac', transport: new HostTransport(port) }]);

    expect(await hub.routines('mac|c1')).toEqual([row]);
    expect((await hub.setRoutine('mac|c1', 'daily', false))[0].enabled).toBe(false);
    expect(sent).toContainEqual({ kind: 'routine-enable', id: 'daily', enabled: false });
  });

  it('lists the face the computer kept after the app opens again', async () => {
    const { port } = link({ 'ai-list': { kind: 'ai-chats', chats: [{ id: 'c1', agent: 'claude', title: 'Hero', updatedAt: 1, createdAt: 1, running: false, face: look }] } });

    expect((await new HostTransport(port).listThreads())[0].face).toEqual(look);
  });
});
