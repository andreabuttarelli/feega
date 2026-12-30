import { describe, expect, it, vi } from 'vitest';
import { AccountState, ServerState, ToHost, ToView, type ViewMessage } from '../../inspect/src/messages';
import { GETTING_FILES, WaitEnd, waitFiles, withStage } from './files-wait';

describe('waitFiles', () => {
  it('returns Ready as soon as the marker file appears', async () => {
    let calls = 0;
    const exists = () => ++calls >= 3;

    const end = await waitFiles('/tmp/mark', { exists, sleep: async () => undefined, pollMs: 1, timeoutMs: 100 });

    expect(end).toBe(WaitEnd.Ready);
    expect(calls).toBe(3);
  });

  it('returns Timeout when the marker never appears', async () => {
    let time = 0;
    const end = await waitFiles('/tmp/mark', {
      exists: () => false,
      now: () => time,
      sleep: async (ms) => {
        time += ms;
      },
      pollMs: 10,
      timeoutMs: 25
    });

    expect(end).toBe(WaitEnd.Timeout);
  });
});

describe('withStage', () => {
  it('posts getting your files on AiList while forwarding to the inner HomeAi', async () => {
    const sent: ViewMessage[] = [];
    const hear = vi.fn();
    const wrapped = withStage(
      {
        handles: (m) => m.kind === ToHost.AiList,
        hear,
        stop: async () => undefined
      },
      (m) => sent.push(m)
    );

    await wrapped.hear({ kind: ToHost.AiList });

    expect(sent).toEqual([{ kind: ToView.Account, state: AccountState.SignedIn }, { kind: ToView.Server, state: ServerState.Detecting, reason: GETTING_FILES }]);
    expect(hear).toHaveBeenCalledWith({ kind: ToHost.AiList });
  });
});
