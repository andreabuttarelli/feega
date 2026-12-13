import { describe, expect, it } from 'vitest';
import { ProblemAction, actionsOf, rolesOf } from './problem-actions';
import { Origin, type Problem } from './problem-pins';
import { Severity } from './site-issues';

const problem = (patch: Partial<Problem>): Problem => ({ id: 'x', origin: Origin.Check, severity: Severity.Warning, from: 'Checks', label: 'l', text: 't', src: null, ...patch });

describe('actionsOf', () => {
  it('offers the agent for checks, personas and Impeccable', () => {
    expect([Origin.Check, Origin.Persona, Origin.Design].map((origin) => actionsOf(problem({ origin })))).toEqual([[ProblemAction.Agent, ProblemAction.Ignore], [ProblemAction.Agent, ProblemAction.Ignore], [ProblemAction.Agent, ProblemAction.Ignore]]);
  });

  it('offers a text fix only when there is one', () => {
    const copy = { rule: 'em-dash', at: 'a:1:1', was: 'a — b', label: 'Em dash', message: 'm', severity: Severity.Warning };
    expect(actionsOf(problem({ origin: Origin.Copy, copy: { ...copy, fixed: 'a, b' } }))).toEqual([ProblemAction.Text, ProblemAction.Agent, ProblemAction.Ignore]);
    expect(actionsOf(problem({ origin: Origin.Copy, copy: { ...copy, fixed: null } }))).toEqual([ProblemAction.Agent, ProblemAction.Ignore]);
  });

  it('offers Link for a token and only the agent for a button', () => {
    const drift = { scope: 'colour', token: '--white', at: { file: 'a', line: 1, col: 1 } } as Problem['drift'];
    expect(actionsOf(problem({ origin: Origin.Drift, drift }))).toEqual([ProblemAction.Link, ProblemAction.Agent, ProblemAction.Ignore]);
    expect(actionsOf(problem({ origin: Origin.Drift }))).toEqual([ProblemAction.Agent, ProblemAction.Ignore]);
  });

  it('offers only Restore for an ignored problem', () => {
    expect(actionsOf(problem({ ignored: true }))).toEqual([ProblemAction.Restore]);
  });
});

describe('rolesOf', () => {
  const drift = { scope: 'colour', token: '--white', at: { file: 'a', line: 1, col: 1 } } as Problem['drift'];

  it('makes the direct fix primary and the agent secondary', () => {
    expect(rolesOf(problem({ origin: Origin.Drift, drift }))).toEqual({ primary: ProblemAction.Link, secondary: ProblemAction.Agent, tertiary: ProblemAction.Ignore });
  });

  it('makes the agent primary when there is no direct fix', () => {
    expect(rolesOf(problem({ origin: Origin.Check }))).toEqual({ primary: ProblemAction.Agent, secondary: null, tertiary: ProblemAction.Ignore });
  });

  it('keeps Restore alone as the tertiary of an ignored problem', () => {
    expect(rolesOf(problem({ ignored: true }))).toEqual({ primary: null, secondary: null, tertiary: ProblemAction.Restore });
  });
});
