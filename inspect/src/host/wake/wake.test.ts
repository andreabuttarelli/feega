import { describe, expect, it } from 'vitest';
import { ProposalState, type Proposal } from '../proposals/proposal';
import type { ProposalRequest } from '../signals/gate';
import { SignalKind } from '../signals/signal';
import { SignalKind as Kind } from '../signals/signal';
import { DEFAULTS, Hold, type WakeSettings } from './settings';
import { Delivery } from './announce';
import { MAX_RUNS, WakeResult, wake, type WakePorts } from './wake';

const request = (fingerprint: string): ProposalRequest => ({ agent: 'developer', signal: { kind: SignalKind.NewCommits, project: 'app', route: '/', fingerprint } });

type Setup = { data?: Proposal[]; due?: ProposalRequest[]; changed?: boolean; locked?: boolean; touches?: boolean; settings?: Partial<WakeSettings>; capped?: string };

function spy(setup: Setup = {}) {
  const calls: string[] = [];
  const saved: Proposal[] = [];
  const settled: string[] = [];
  const notes: (string | null)[] = [];
  const announced: string[] = [];
  const asked: string[] = [];
  let tree = 'clean';
  const kept = { current: { ...DEFAULTS, ...setup.settings } };
  const ports: WakePorts = {
    project: 'app',
    announce: async (p, delivery) => void announced.push(`${p.id}:${delivery}`),
    run: { set: async (info) => void notes.push(info ? info.agent : null) },
    settings: { load: async () => kept.current, save: async (next) => void (kept.current = next) },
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
    spend: { admit: async (role) => (asked.push(role), setup.capped ?? null) },
    data: async () => (calls.push('data'), setup.data ?? []),
    save: async (p) => void saved.push(p),
    now: () => '2026-12-20T10:00:00.000Z',
    newId: () => 'abc12345'
  };

  return { ports, calls, saved, settled, kept, notes, announced, asked };
}

describe('wake and the spending caps', () => {
  it('asks the cap before a run and runs when it is clear', async () => {
    const { ports, calls, asked } = spy({ due: [request('a')] });

    await wake(ports);

    expect(asked).toEqual(['developer']);
    expect(calls).toEqual(['start', 'agent', 'stop', 'free']);
  });

  it('holds a request the cap refuses, leaves it waiting and says why', async () => {
    const { ports, calls, settled, kept, asked } = spy({ due: [request('a')], capped: 'Daily cap reached: the wake routine used 3 of 3 runs today.' });

    expect(await wake(ports)).toBe(WakeResult.Idle);
    expect(asked).toEqual(['developer']);
    expect(calls).toEqual(['free']);
    expect(settled).toEqual([]);
    expect(kept.current.held).toBe(Hold.Capped);
  });
});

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

  it('holds the request, quietly, when the daily budget is spent', async () => {
    const { ports, calls, settled, kept } = spy({ due: [request('a')], settings: { usage: { day: '2026-12-20', runs: 3 } } });

    expect(await wake(ports)).toBe(WakeResult.Idle);
    expect(calls).toEqual(['free']);
    expect(settled).toEqual([]);
    expect(kept.current.held).toBe(Hold.OverBudget);
  });

  it('holds the request while paused or off', async () => {
    const paused = spy({ due: [request('a')], settings: { pausedUntil: Date.parse('2026-12-20T11:00:00.000Z') } });
    const off = spy({ due: [request('a')], settings: { enabled: false } });

    await wake(paused.ports);
    await wake(off.ports);

    expect([paused.kept.current.held, off.kept.current.held]).toEqual([Hold.Paused, Hold.Off]);
    expect(paused.calls).not.toContain('agent');
    expect(off.calls).not.toContain('agent');
  });

  it('drops a skipped kind without running it, and runs the next one', async () => {
    const other = { ...request('b'), signal: { ...request('b').signal, kind: Kind.IdleSession } };
    const { ports, calls, settled } = spy({ due: [request('a'), other], settings: { skipped: [Kind.NewCommits] } });

    await wake(ports);

    expect(settled).toEqual(['a', 'b']);
    expect(calls.filter((c) => c === 'agent')).toHaveLength(1);
  });

  it('counts the run against the budget', async () => {
    const { ports, kept } = spy({ due: [request('a')] });

    await wake(ports);

    expect(kept.current.usage).toEqual({ day: '2026-12-20', runs: 1 });
  });

  it('tells who is working while the agent runs, and clears it after', async () => {
    const { ports, notes } = spy({ due: [request('a')] });

    await wake(ports);

    expect(notes).toEqual(['developer', null]);
  });

  it('announces a ready proposal once, by notification', async () => {
    const { ports, announced } = spy({ due: [request('a')] });

    await wake(ports);

    expect(announced).toEqual([`abc12345:${Delivery.Notify}`]);
  });

  it('opens Feega instead when the setting says so', async () => {
    const { ports, announced } = spy({ due: [request('a')], settings: { autoOpen: true } });

    await wake(ports);

    expect(announced).toEqual([`abc12345:${Delivery.Open}`]);
  });

  it('announces nothing for a failed run or an empty variant', async () => {
    const failed = spy({ due: [request('a')], touches: true });
    const empty = spy({ due: [request('a')], changed: false });

    await wake(failed.ports);
    await wake(empty.ports);

    expect([...failed.announced, ...empty.announced]).toEqual([]);
  });
});

describe('wake and the data agent', () => {
  const found: Proposal = { id: 'd1', agent: 'data', project: 'app', route: '/', line: 'Posts has no rows', variant: '', signal: { kind: 'data-health', fingerprint: 'empty:posts' }, state: ProposalState.Ready, at: '2026-12-20T10:00:00.000Z', data: { finding: 'empty', view: 'posts', files: [] } };

  it('is off by default: the data check does not run', async () => {
    const { ports, calls } = spy({ data: [found] });

    await wake(ports);

    expect(DEFAULTS.data).toBe(false);
    expect(calls).not.toContain('data');
  });

  it('when on, announces what it found and runs no agent, server or variant', async () => {
    const { ports, calls, announced } = spy({ data: [found], settings: { data: true } });

    await wake(ports);

    expect(announced).toEqual([`d1:${Delivery.Notify}`]);
    expect(calls).not.toContain('agent');
    expect(calls).not.toContain('start');
  });

  it('stays quiet when wakeups are off or paused', async () => {
    const { ports, calls } = spy({ data: [found], settings: { data: true, enabled: false } });

    await wake(ports);

    expect(calls).not.toContain('data');
  });
});

