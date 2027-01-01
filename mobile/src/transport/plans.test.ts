import { describe, expect, it } from 'vitest';
import { FixtureTransport } from './fixture';
import { HostTransport, type HostLink } from './host';
import { PlanAct, PlanState, PlanWay, type PlanRow } from './types';

const fakeLink = () => {
  const sent: any[] = [];
  const handlers = new Set<(message: any) => void>();
  const closers = new Set<() => void>();
  const link: HostLink = {
    send: (message) => void sent.push(message),
    listen: (handle) => (handlers.add(handle), () => void handlers.delete(handle)),
    closed: (handle) => (closers.add(handle), () => void closers.delete(handle))
  };

  return { link, sent, hear: (message: unknown) => handlers.forEach((handle) => handle(message)) };
};

const ROW: PlanRow = {
  agent: 'claude',
  label: 'Claude',
  way: PlanWay.PasteCode,
  state: PlanState.Out,
  url: null,
  code: null,
  problem: null
};

describe('HostTransport plans', () => {
  it('requests the list and forwards updates until unsubscribed', () => {
    const { link, sent, hear } = fakeLink();
    const seen: PlanRow[][] = [];
    const stop = new HostTransport(link).plans((rows) => seen.push(rows));

    expect(sent).toEqual([{ kind: 'plans-list' }]);

    hear({ kind: 'plans', plans: [ROW] });
    stop();
    hear({ kind: 'plans', plans: [] });

    expect(seen).toEqual([[ROW]]);
  });

  it('sends each plan action with the expected message', () => {
    const { link, sent } = fakeLink();
    const transport = new HostTransport(link);

    transport.plan(PlanAct.Start, 'claude');
    transport.plan(PlanAct.Code, 'claude', 'abc-123');
    transport.plan(PlanAct.Code, 'opencode', 'sk-ant-123', 'anthropic');
    transport.plan(PlanAct.Cancel, 'claude');
    transport.plan(PlanAct.Leave, 'codex');
    transport.plan(PlanAct.Leave, 'opencode', undefined, 'anthropic');

    expect(sent).toEqual([
      { kind: 'plan-start', agent: 'claude' },
      { kind: 'plan-code', agent: 'claude', code: 'abc-123' },
      { kind: 'plan-code', agent: 'opencode', code: 'sk-ant-123', provider: 'anthropic' },
      { kind: 'plan-cancel', agent: 'claude' },
      { kind: 'plan-leave', agent: 'codex' },
      { kind: 'plan-leave', agent: 'opencode', provider: 'anthropic' }
    ]);
  });
});

describe('FixtureTransport plans', () => {
  it('emits sample accounts and updates state on actions', () => {
    const transport = new FixtureTransport();
    const seen: PlanRow[][] = [];
    const stop = transport.plans((rows) => seen.push(rows));

    expect(seen[0].length).toBeGreaterThan(0);
    expect(seen[0].some((row) => row.way === PlanWay.PasteCode)).toBe(true);
    expect(seen[0].some((row) => row.way === PlanWay.ShowCode)).toBe(true);

    const pasteAgent = seen[0].find((row) => row.way === PlanWay.PasteCode)!.agent;
    transport.plan(PlanAct.Start, pasteAgent);
    expect(seen.at(-1)?.find((row) => row.agent === pasteAgent)?.state).toBe(PlanState.Waiting);

    transport.plan(PlanAct.Code, pasteAgent, 'sample-code');
    expect(seen.at(-1)?.find((row) => row.agent === pasteAgent)?.state).toBe(PlanState.In);

    transport.plan(PlanAct.Leave, pasteAgent);
    expect(seen.at(-1)?.find((row) => row.agent === pasteAgent)?.state).toBe(PlanState.Out);

    stop();
  });
});
