import { describe, expect, it, vi } from 'vitest';
import { NOTIFY_LIMIT_PER_HOUR, NOTIFY_MAX_CHARS, NotifyOutcome, notifyHost, type NotifyHostDeps } from './notify-host';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const HOUR_MS = 3_600_000;

function fixture(over: Partial<NotifyHostDeps> = {}) {
  const deliver = vi.fn().mockResolvedValue(NotifyOutcome.Sent);
  const confirm = vi.fn().mockResolvedValue(true);
  let now = NOW;
  const deps: NotifyHostDeps = { chat: () => ({ slug: 'growth', taint: null }), agentOf: async () => 'Growth', project: () => 'my-app', confirm, deliver, now: () => now, ...over };

  return { ask: notifyHost(deps), deliver, confirm, later: (ms: number) => (now += ms) };
}

const ASK = { chat: 'c1', text: 'deploy finished' };

describe('notifyHost', () => {
  it('delivers the text with the agent, the project and the chat', async () => {
    const { ask, deliver } = fixture();

    const reply = await ask(ASK);

    expect(reply.outcome).toBe(NotifyOutcome.Sent);
    expect(deliver).toHaveBeenCalledWith({ text: 'deploy finished', agent: 'Growth', project: 'my-app', chat: 'c1' });
  });

  it('asks the user first when the run read untrusted content, and sends nothing if refused', async () => {
    const confirm = vi.fn().mockResolvedValue(false);
    const { ask, deliver } = fixture({ chat: () => ({ slug: 'growth', taint: 'it read the web' }), confirm });

    const reply = await ask(ASK);

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('it read the web'), 'Send');
    expect(reply.outcome).toBe(NotifyOutcome.Refused);
    expect(deliver).not.toHaveBeenCalled();
  });

  it('sends once the user approves a tainted run', async () => {
    const { ask, deliver } = fixture({ chat: () => ({ slug: 'growth', taint: 'it read an email' }) });

    expect((await ask(ASK)).outcome).toBe(NotifyOutcome.Sent);
    expect(deliver).toHaveBeenCalledOnce();
  });

  it('treats a chat it does not know as unattended and asks', async () => {
    const { ask, confirm } = fixture({ chat: () => null });

    await ask(ASK);

    expect(confirm).toHaveBeenCalledOnce();
  });

  it('does not ask when the run is clean', async () => {
    const { ask, confirm } = fixture();

    await ask(ASK);

    expect(confirm).not.toHaveBeenCalled();
  });

  it('refuses the eleventh message in an hour from the same agent and project', async () => {
    const { ask, deliver } = fixture();
    for (let n = 0; n < NOTIFY_LIMIT_PER_HOUR; n++) {
      await ask(ASK);
    }

    const reply = await ask(ASK);

    expect(reply.outcome).toBe(NotifyOutcome.Limited);
    expect(deliver).toHaveBeenCalledTimes(NOTIFY_LIMIT_PER_HOUR);
  });

  it('allows messages again an hour later', async () => {
    const { ask, later } = fixture();
    for (let n = 0; n < NOTIFY_LIMIT_PER_HOUR; n++) {
      await ask(ASK);
    }
    later(HOUR_MS + 1);

    expect((await ask(ASK)).outcome).toBe(NotifyOutcome.Sent);
  });

  it('does not count a message the user refused or that was not connected', async () => {
    const deliver = vi.fn().mockResolvedValue(NotifyOutcome.NotConnected);
    const { ask } = fixture({ deliver });
    for (let n = 0; n < NOTIFY_LIMIT_PER_HOUR + 2; n++) {
      expect((await ask(ASK)).outcome).toBe(NotifyOutcome.NotConnected);
    }
  });

  it('refuses text over the length limit and empty text', async () => {
    const { ask, deliver } = fixture();

    expect((await ask({ chat: 'c1', text: 'x'.repeat(NOTIFY_MAX_CHARS + 1) })).outcome).toBe(NotifyOutcome.Refused);
    expect((await ask({ chat: 'c1', text: '  ' })).outcome).toBe(NotifyOutcome.Refused);
    expect(deliver).not.toHaveBeenCalled();
  });

  it('says clearly that Telegram is not connected, with what to do', async () => {
    const { ask } = fixture({ deliver: vi.fn().mockResolvedValue(NotifyOutcome.NotConnected) });

    const reply = await ask(ASK);

    expect(reply.note).toMatch(/not connected/i);
    expect(reply.note).toMatch(/Connect Telegram/);
  });

  it('says so when this editor is not a paired host', async () => {
    const { ask } = fixture({ deliver: null });

    const reply = await ask(ASK);

    expect(reply.outcome).toBe(NotifyOutcome.NotConnected);
    expect(reply.note).toMatch(/npx feega host/);
  });

  it('reports an unreachable Feega without sending twice', async () => {
    const { ask } = fixture({ deliver: vi.fn().mockResolvedValue(NotifyOutcome.Unreachable) });

    expect((await ask(ASK)).outcome).toBe(NotifyOutcome.Unreachable);
  });
});
