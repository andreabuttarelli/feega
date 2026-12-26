import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { App, MessageState, agentView, gmailDelivery, outbox, type Deliver } from './outbox';

const draft = { app: App.Gmail, title: 'Answer Maya about teams', to: 'maya@northwind.studio', subject: 'Re: teams', body: 'Yes, it works for six.', agent: 'Designer' };

function setup(deliver: Deliver = async () => ({ ok: true })) {
  const root = mkdtempSync(join(tmpdir(), 'outbox-'));
  let n = 0;
  const make = (d: Deliver = deliver) => outbox({ root: () => root, deliver: d, now: () => 1000, newId: () => `m${++n}` });

  return { root, make, box: make() };
}

describe('the outbox', () => {
  it('keeps a prepared message on disk, with nobody running', async () => {
    const { make, box } = setup();
    const made = await box.prepare(draft);

    const again = await make().list();

    expect(again).toEqual([expect.objectContaining({ id: made.id, state: MessageState.Prepared, to: draft.to })]);
  });

  it('refuses a message with no recipient or no body', async () => {
    const { box } = setup();

    await expect(box.prepare({ ...draft, to: 'nobody' })).rejects.toThrow();
    await expect(box.prepare({ ...draft, body: ' ' })).rejects.toThrow();
  });

  it('refuses a title with a path or a tool name and asks for plain words', async () => {
    const { box } = setup();

    await expect(box.prepare({ ...draft, title: 'GMAIL_SEND_EMAIL for maya' })).rejects.toThrow('plain words');
  });

  it('the agent can prepare and read but has no way to send', async () => {
    const { box } = setup();
    const view = agentView(box) as Record<string, unknown>;

    expect(Object.keys(view).sort()).toEqual(['list', 'prepare']);
    expect(view.send).toBeUndefined();
  });

  it('edits the body in place while it waits', async () => {
    const { box } = setup();
    const made = await box.prepare(draft);

    await box.edit(made.id, { body: 'Changed' });

    expect((await box.list())[0].body).toBe('Changed');
  });

  it('sends nothing until the explicit yes, then once', async () => {
    const deliver = vi.fn(async () => ({ ok: true as const }));
    const { box } = setup(deliver);
    const made = await box.prepare(draft);

    expect(deliver).not.toHaveBeenCalled();
    expect(await box.send(made.id)).toEqual({ ok: true });
    const second = await box.send(made.id);

    expect(deliver).toHaveBeenCalledTimes(1);
    expect(second.ok).toBe(false);
    expect((await box.list())[0].state).toBe(MessageState.Sent);
  });

  it('two yes at the same moment send once', async () => {
    const deliver = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));

      return { ok: true as const };
    });
    const { box } = setup(deliver);
    const made = await box.prepare(draft);

    await Promise.all([box.send(made.id), box.send(made.id)]);

    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('a refused send stays editable and can be sent again', async () => {
    const deliver = vi.fn().mockResolvedValueOnce({ ok: false, reason: 'Gmail is not connected' }).mockResolvedValueOnce({ ok: true });
    const { box } = setup(deliver);
    const made = await box.prepare(draft);

    expect(await box.send(made.id)).toEqual({ ok: false, reason: 'Gmail is not connected' });
    expect((await box.list())[0].state).toBe(MessageState.Failed);
    expect(await box.send(made.id)).toEqual({ ok: true });
  });

  it('an app that dies mid-send never sends it again on its own', async () => {
    const dying = vi.fn(async () => new Promise<never>(() => undefined));
    const { root, make, box } = setup(dying);
    const made = await box.prepare(draft);
    void box.send(made.id);
    await vi.waitFor(() => expect(dying).toHaveBeenCalled());

    const restarted = outbox({ root: () => root, deliver: vi.fn(async () => ({ ok: true as const })), now: () => 2000, newId: () => 'x' });
    await restarted.recover();

    expect((await restarted.list())[0].state).toBe(MessageState.Unknown);
    expect((await restarted.send(made.id)).ok).toBe(false);
    expect(make).toBeDefined();
  });

  it('the person can say whether an unknown one went out', async () => {
    const dying = vi.fn(async () => new Promise<never>(() => undefined));
    const { root, box } = setup(dying);
    const made = await box.prepare(draft);
    void box.send(made.id);
    await vi.waitFor(() => expect(dying).toHaveBeenCalled());
    const restarted = outbox({ root: () => root, deliver: async () => ({ ok: true }), now: () => 1, newId: () => 'y' });
    await restarted.recover();

    await restarted.settle(made.id, MessageState.Prepared);

    expect((await restarted.list())[0].state).toBe(MessageState.Prepared);
  });

  it('a no keeps nothing to send and can be undone', async () => {
    const { box } = setup();
    const made = await box.prepare(draft);

    await box.discard(made.id);
    expect((await box.send(made.id)).ok).toBe(false);
    await box.restore(made.id);

    expect((await box.list())[0].state).toBe(MessageState.Prepared);
  });

  it('a delivery that throws may have gone out, so it is unknown and not retried', async () => {
    const deliver = vi.fn(async () => {
      throw new Error('Connection reset');
    });
    const { box } = setup(deliver);
    const made = await box.prepare(draft);

    const out = await box.send(made.id);

    expect(out.ok).toBe(false);
    expect((await box.list())[0].state).toBe(MessageState.Unknown);
    await box.send(made.id);
    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('writes one file per message', async () => {
    const { root, box } = setup();
    await box.prepare(draft);
    await box.prepare(draft);

    expect(readdirSync(join(root, '.feega', 'outbox'))).toHaveLength(2);
  });
});

describe('Gmail delivery', () => {
  it('sends through the connected app with the message as it is now', async () => {
    const runTool = vi.fn(async () => ({}));

    const out = await gmailDelivery(runTool)({ ...draft, id: 'm', at: 1, state: MessageState.Sending });

    expect(out).toEqual({ ok: true });
    expect(runTool).toHaveBeenCalledWith('GMAIL_SEND_EMAIL', { recipient_email: draft.to, subject: draft.subject, body: draft.body, is_html: false, include_signature: false });
  });

  it('reads an unsuccessful answer as not sent, with its error', async () => {
    const out = await gmailDelivery(async () => ({ successful: false, error: 'No Gmail connection' }))({ ...draft, id: 'm', at: 1, state: MessageState.Sending });

    expect(out).toEqual({ ok: false, reason: 'No Gmail connection' });
  });
});
