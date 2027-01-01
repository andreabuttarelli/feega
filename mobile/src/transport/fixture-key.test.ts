import { describe, expect, it } from 'vitest';
import { FixtureTransport } from './fixture';
import { PlanAct, PlanState, PlanWay, type PlanRow } from './types';

describe('FixtureTransport key account', () => {
  it('includes a key sample row that waits for the opencode.ai page and signs in on code', () => {
    const transport = new FixtureTransport();
    const seen: PlanRow[][] = [];
    const stop = transport.plans((rows) => seen.push(rows));
    const row = seen[0].find((each) => each.way === PlanWay.Key)!;

    expect(row).toMatchObject({ agent: 'opencode', label: 'OpenCode', state: PlanState.Out });

    transport.plan(PlanAct.Start, row.agent);
    expect(seen.at(-1)?.find((each) => each.agent === row.agent)).toMatchObject({ state: PlanState.Waiting, url: 'https://opencode.ai/auth', code: null });

    transport.plan(PlanAct.Code, row.agent, 'sk-key-123456', 'anthropic');
    const afterAdd = seen.at(-1)?.find((each) => each.agent === row.agent);
    expect(afterAdd?.state).toBe(PlanState.In);
    expect(afterAdd?.providers?.filter((p) => p.connected).map((p) => p.id)).toEqual(['anthropic']);

    transport.plan(PlanAct.Start, row.agent);
    transport.plan(PlanAct.Code, row.agent, 'sk-key-654321', 'openai');
    transport.plan(PlanAct.Leave, row.agent, undefined, 'anthropic');
    const afterLeaveOne = seen.at(-1)?.find((each) => each.agent === row.agent);
    expect(afterLeaveOne?.state).toBe(PlanState.In);
    expect(afterLeaveOne?.providers?.filter((p) => p.connected).map((p) => p.id)).toEqual(['openai']);

    transport.plan(PlanAct.Leave, row.agent);
    expect(seen.at(-1)?.find((each) => each.agent === row.agent)?.state).toBe(PlanState.Out);

    stop();
  });
});
