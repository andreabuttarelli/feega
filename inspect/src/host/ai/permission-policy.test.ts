import { describe, expect, it } from 'vitest';
import { ActionClass } from '../governance/action-class';
import { Mode, allMode } from '../governance/policy-table';
import { Policy, answerOf, isPolicy, policyOf } from './permission-policy';

const options = [
  { id: 'reject', name: 'Reject', allows: false },
  { id: 'allow', name: 'Allow', allows: true }
];

const tool = (kind: string, title = '') => ({ kind, title });

describe('the permission policy', () => {
  it('asks every time by default', () => {
    expect(answerOf(Policy.Ask, tool('edit'), options)).toEqual({ mode: Mode.Ask, optionId: null });
  });

  it('lets edits through and still asks for commands', () => {
    expect(answerOf(Policy.Edits, tool('edit'), options).optionId).toBe('allow');
    expect(answerOf(Policy.Edits, tool('execute'), options).mode).toBe(Mode.Ask);
    expect(answerOf(Policy.Edits, tool('fetch'), options).mode).toBe(Mode.Ask);
  });

  it('allows everything but approving when told to', () => {
    expect(answerOf(Policy.All, tool('execute'), options).optionId).toBe('allow');
    expect(answerOf(Policy.All, tool('other', 'feega_proposal_approve'), options)).toEqual({ mode: Mode.Block, optionId: 'reject' });
  });

  it('asks when the agent offers no allowing option', () => {
    expect(answerOf(Policy.All, tool('edit'), [options[0]])).toEqual({ mode: Mode.Ask, optionId: null });
  });

  it('refuses without an answer when the agent offers no rejecting option', () => {
    expect(answerOf({ table: allMode(Mode.Block) }, tool('edit'), [options[1]])).toEqual({ mode: Mode.Block, optionId: null });
  });

  it('follows a table of rules per class', () => {
    const rules = { table: { ...allMode(Mode.Ask), [ActionClass.Edit]: Mode.Allow, [ActionClass.Run]: Mode.Block } };

    expect(answerOf(rules, tool('edit'), options).optionId).toBe('allow');
    expect(answerOf(rules, tool('execute'), options)).toEqual({ mode: Mode.Block, optionId: 'reject' });
    expect(answerOf(rules, tool('fetch'), options).mode).toBe(Mode.Ask);
  });

  it('recognises only its own values', () => {
    expect(isPolicy('edits')).toBe(true);
    expect(isPolicy('yolo')).toBe(false);
  });

  it('prefers the project choice, then the setting, then asking', () => {
    expect(policyOf('all', 'edits')).toBe(Policy.All);
    expect(policyOf(undefined, 'edits')).toBe(Policy.Edits);
    expect(policyOf(undefined, undefined)).toBe(Policy.Ask);
  });
});
