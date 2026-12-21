import { describe, expect, it } from 'vitest';
import { AcpId } from '../ai/acp-agents';
import { Origin, Plan, Why, planOf } from './plan';

const base = { origin: Origin.Local, resumable: true, agent: AcpId.Claude, picked: null, installed: [AcpId.Claude, AcpId.Codex] };

describe('planOf', () => {
  it('resumes a local session of an installed agent that can load it', () => {
    expect(planOf(base)).toEqual({ plan: Plan.Resume, agent: AcpId.Claude });
  });

  it('resumes when the picked agent is the session agent', () => {
    expect(planOf({ ...base, picked: AcpId.Claude })).toEqual({ plan: Plan.Resume, agent: AcpId.Claude });
  });

  it('summarises into a different picked agent', () => {
    expect(planOf({ ...base, picked: AcpId.Codex })).toEqual({ plan: Plan.Summary, agent: AcpId.Codex, why: Why.OtherAgent });
  });

  it('summarises when the agent cannot load sessions', () => {
    expect(planOf({ ...base, resumable: false })).toEqual({ plan: Plan.Summary, agent: AcpId.Claude, why: Why.CannotLoad });
  });

  it('summarises when the session agent is not installed, into the first installed one', () => {
    expect(planOf({ ...base, installed: [AcpId.Codex] })).toEqual({ plan: Plan.Summary, agent: AcpId.Codex, why: Why.NotInstalled });
  });

  it.each([Origin.Pasted, Origin.File])('always summarises %s transcripts', (origin) => {
    expect(planOf({ ...base, origin, agent: null })).toEqual({ plan: Plan.Summary, agent: AcpId.Claude, why: Why.NoSession });
  });

  it('keeps the picked agent for a pasted transcript', () => {
    expect(planOf({ ...base, origin: Origin.Pasted, agent: null, picked: AcpId.Codex })).toEqual({ plan: Plan.Summary, agent: AcpId.Codex, why: Why.NoSession });
  });

  it('has no plan when no agent is installed', () => {
    expect(planOf({ ...base, installed: [] })).toBeNull();
  });
});
