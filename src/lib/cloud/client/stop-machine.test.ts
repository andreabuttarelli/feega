import { describe, expect, it } from 'vitest';
import { StopAnswer, stopMachine } from './stop-machine';

function server(replies: { status: number; body: unknown }[]) {
  const bodies: Record<string, unknown>[] = [];
  const send = (async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    const { status, body } = replies.shift()!;

    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;

  return { bodies, send };
}

describe('stopping a machine', () => {
  it('stops when nothing would be lost', async () => {
    const { send } = server([{ status: 200, body: { ok: true } }]);

    expect(await stopMachine('p1', { discard: false }, send)).toEqual({ answer: StopAnswer.Stopped });
  });

  it('says how many files would be lost and does not stop', async () => {
    const message = 'Stopping now loses 2 files changed since the last save.';
    const { send, bodies } = server([{ status: 409, body: { ok: false, error: 'unsaved_changes', files: 2, message } }]);

    expect(await stopMachine('p1', { discard: false }, send)).toEqual({ answer: StopAnswer.Unsaved, files: 2, message });
    expect(bodies).toEqual([{ project: 'p1' }]);
  });

  it('stops anyway only when asked, sending the discard flag', async () => {
    const { send, bodies } = server([{ status: 200, body: { ok: true } }]);
    await stopMachine('p1', { discard: true }, send);

    expect(bodies).toEqual([{ project: 'p1', discard: true }]);
  });

  it('reports a failure that is not about unsaved work', async () => {
    const { send } = server([{ status: 502, body: { ok: false, error: 'stop_unverified' } }]);

    expect(await stopMachine('p1', { discard: false }, send)).toEqual({ answer: StopAnswer.Failed });
  });
});
