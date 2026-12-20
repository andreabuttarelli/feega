import { describe, expect, it } from 'vitest';
import { ProposalState, type Proposal } from '../proposals/proposal';
import type { ProposalRequest } from '../signals/gate';
import { SignalKind } from '../signals/signal';
import { MAX_RUNS, WakeResult, wake, type WakePorts } from './wake';

const request = (fingerprint: string): ProposalRequest => ({ agent: 'developer', signal: { kind: SignalKind.NewCommits, project: 'app', route: '/', fingerprint } });

type Setup = { due?: ProposalRequest[]; changed?: boolean; locked?: boolean; touches?: boolean };

function spy(setup: Setup = {}) {
  const calls: string[] = [];
  const saved: Proposal[] = [];
  const settled: string[] = [];
  let tree = 'clean';
  const ports: WakePorts = {
    project: 'app',
    lock: { take: async () => !setup.locked, free: async () => void calls.push('free') },
    due: async () => setup.due ?? [],
    settle: async (r) => void settled.push(r.signal.fingerprint),
    server: { start: async () => (calls.push('start'), () => void calls.push('stop')) },
    variants: { create: async () => 'v1', changed: async () => setup.changed ?? true, discard: async () => void calls.push('discard') },
    tree: async () => tree,
    agent: {
      run: async () => {
        calls.push('agent');
        tree = setup.touches ? 'dirty' : tree;

        return 'Tightened the hero spacing.\nMore detail.';
      }
    },
    save: async (p) => void saved.push(p),
    now: () => '2026-12-20T10:00:00.000Z',
    newId: () => 'abc12345'
  };

  return { ports, calls, saved, settled };
}

describe('wake', () => {
  it('exits quietly when nothing is due: no server, no agent', async () => {
    const { ports, calls, saved } = spy();

    expect(await wake(ports)).toBe(WakeResult.Idle);
    expect(calls).toEqual(['free']);
    expect(saved).toEqual([]);
  });

  it('does nothing while another wake holds the lock', async () => {
    const { ports, calls } = spy({ due: [request('a')], locked: true });

    expect(await wake(ports)).toBe(WakeResult.Busy);
    expect(calls).toEqual([]);
  });

  it('records a ready proposal from a change, then stops the server', async () => {
    const { ports, calls, saved, settled } = spy({ due: [request('a')] });

    expect(await wake(ports)).toBe(WakeResult.Worked);
    expect(calls).toEqual(['start', 'agent', 'stop', 'free']);
    expect(settled).toEqual(['a']);
    expect(saved).toEqual([{ id: 'abc12345', agent: 'developer', project: 'app', route: '/', line: 'Tightened the hero spacing.', variant: 'v1', signal: { kind: SignalKind.NewCommits, fingerprint: 'a' }, state: ProposalState.Ready, at: '2026-12-20T10:00:00.000Z' }]);
  });

  it('offers nothing when the agent left the variant empty', async () => {
    const { ports, calls, saved, settled } = spy({ due: [request('a')], changed: false });

    await wake(ports);

    expect(saved).toEqual([]);
    expect(calls).toContain('discard');
    expect(settled).toEqual(['a']);
  });

  it('marks the run failed and discards the variant when the agent touched the base files', async () => {
    const { ports, calls, saved } = spy({ due: [request('a')], touches: true });

    await wake(ports);

    expect(saved.map((p) => p.state)).toEqual([ProposalState.Failed]);
    expect(calls).toContain('discard');
  });

  it('marks the run failed and still stops the server when the agent throws', async () => {
    const { ports, calls, saved } = spy({ due: [request('a')] });
    ports.agent.run = async () => {
      throw new Error('no agent installed');
    };

    await wake(ports);

    expect(saved).toEqual([expect.objectContaining({ state: ProposalState.Failed, line: 'no agent installed' })]);
    expect(calls).toEqual(['start', 'stop', 'discard', 'free']);
  });

  it('runs at most MAX_RUNS requests per wake', async () => {
    const { ports, settled } = spy({ due: [request('a'), request('b'), request('c')] });

    await wake(ports);

    expect(settled).toHaveLength(MAX_RUNS);
  });
});
