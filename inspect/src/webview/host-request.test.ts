import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { REQUEST_TIMEOUT_MS, requester } from './host-request';

let sent: HostMessage[];
let ask: ReturnType<typeof requester>;

const reply = (kind: ToView) => ({ kind }) as ViewMessage;

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  ask = requester({ send: (message) => void sent.push(message) });
});

afterEach(() => vi.useRealTimers());

describe('a host request', () => {
  it('sends the message and resolves on the matching reply', async () => {
    const outcome = ask.request({ kind: ToHost.GitPull }, [ToView.GitResult]);
    expect(sent).toEqual([{ kind: ToHost.GitPull }]);

    const answer = reply(ToView.GitResult);
    ask.heard(answer);

    await expect(outcome).resolves.toBe(answer);
  });

  it('ignores replies of another kind', async () => {
    let done = false;
    void ask.request({ kind: ToHost.GitPull }, [ToView.GitResult]).then(() => (done = true));
    ask.heard(reply(ToView.Status));
    await vi.advanceTimersByTimeAsync(0);

    expect(done).toBe(false);
  });

  it('rejects after the timeout', async () => {
    const outcome = ask.request({ kind: ToHost.GitPull }, [ToView.GitResult]);
    const caught = expect(outcome).rejects.toThrow(/did not answer/);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);

    await caught;
  });

  it('rejects with the reason when the reply is a failure', async () => {
    const outcome = ask.request({ kind: ToHost.GitPull }, [ToView.GitResult], { failure: () => 'rebase needed' });
    ask.heard(reply(ToView.GitResult));

    await expect(outcome).rejects.toThrow('rebase needed');
  });

  it('keeps waiting until the reply is the final one', async () => {
    let done = false;
    const outcome = ask.request({ kind: ToHost.GitPull }, [ToView.GitResult], { done: (answer) => answer.kind === ToView.GitResult && 'final' in answer });
    void outcome.then(() => (done = true));
    ask.heard(reply(ToView.GitResult));
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toBe(false);

    ask.heard({ ...reply(ToView.GitResult), final: true } as ViewMessage);

    await expect(outcome).resolves.toBeDefined();
  });

  it('stops waiting once answered, so a late reply does nothing', async () => {
    const first = ask.request({ kind: ToHost.GitPull }, [ToView.GitResult]);
    ask.heard(reply(ToView.GitResult));
    await first;
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS * 2);

    expect(() => ask.heard(reply(ToView.GitResult))).not.toThrow();
  });
});
