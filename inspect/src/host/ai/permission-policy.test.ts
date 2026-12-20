import { describe, expect, it } from 'vitest';
import { ActionClass } from '../governance/action-class';
import { Mode, allMode } from '../governance/policy-table';
import { parseGovernance, rulesFor } from '../governance/config';
import { TaintSource } from '../governance/taint';
import { Policy, PRESETS, answerOf, isPolicy, policyOf } from './permission-policy';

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
    expect(answerOf(Policy.Auto, tool('execute'), options).optionId).toBe('allow');
    expect(answerOf(Policy.Auto, tool('other', 'feega_proposal_approve'), options)).toEqual({ mode: Mode.Block, optionId: 'reject' });
  });

  it.each([Policy.Ask, Policy.Edits, Policy.Auto])('never asks about the cursor of Feega itself in %s', (policy) => {
    expect(answerOf(policy, tool('other', 'feega: feega_point'), options)).toEqual({ mode: Mode.Allow, optionId: 'allow' });
  });

  it('never asks about the cursor even when a project asks for every command', () => {
    const rules = { table: { ...allMode(Mode.Allow), [ActionClass.Run]: Mode.Ask } };

    expect(answerOf(rules, tool('other', 'feega: feega_point'), options, [TaintSource.Web]).mode).toBe(Mode.Allow);
  });

  it.each(['update_plan', 'todowrite', 'task', 'view_image', 'opencode_list', 'codex_apply_patch_approval'])('answers the own tool %s of a runner at once in Auto', (title) => {
    expect(answerOf(Policy.Auto, tool('other', title), options)).toEqual({ mode: Mode.Allow, optionId: 'allow' });
  });

  it('still asks before Feega edits something in Ask', () => {
    expect(answerOf(Policy.Ask, tool('other', 'feega: feega_variant'), options).mode).toBe(Mode.Ask);
  });

  it('asks when the agent offers no allowing option', () => {
    expect(answerOf(Policy.Auto, tool('edit'), [options[0]])).toEqual({ mode: Mode.Ask, optionId: null });
  });

  it('refuses without an answer when the agent offers no rejecting option', () => {
    expect(answerOf({ table: allMode(Mode.Block) }, tool('edit'), [options[1]])).toMatchObject({ mode: Mode.Block, optionId: null });
  });

  it('follows a table of rules per class', () => {
    const rules = { table: { ...allMode(Mode.Ask), [ActionClass.Edit]: Mode.Allow, [ActionClass.Run]: Mode.Block } };

    expect(answerOf(rules, tool('edit'), options).optionId).toBe('allow');
    expect(answerOf(rules, tool('execute'), options)).toMatchObject({ mode: Mode.Block, optionId: 'reject' });
    expect(answerOf(rules, tool('fetch'), options).mode).toBe(Mode.Ask);
  });

  it('recognises only its own values', () => {
    expect(isPolicy('edits')).toBe(true);
    expect(isPolicy('yolo')).toBe(false);
  });

  it('prefers the project choice, then the setting, then Auto', () => {
    expect(policyOf('all', 'edits')).toBe(Policy.Auto);
    expect(policyOf(undefined, 'edits')).toBe(Policy.Edits);
    expect(policyOf(undefined, undefined)).toBe(Policy.Auto);
    expect(policyOf('ask', undefined)).toBe(Policy.Ask);
    expect(policyOf(undefined, 'ask')).toBe(Policy.Ask);
  });

  it('keeps a project that saved the old Allow all on its new name', () => {
    expect(policyOf('all', undefined)).toBe(Policy.Auto);
  });
});

describe('the Auto preset', () => {
  const rules = (governance = '{}') => rulesFor(parseGovernance(governance), PRESETS[Policy.Auto], 'claude');

  it('gives a normal edit and a normal command no prompt', () => {
    expect(answerOf(rules(), tool('edit'), options).optionId).toBe('allow');
    expect(answerOf(rules(), { kind: 'execute', title: 'npm test', command: 'npm test' }, options).optionId).toBe('allow');
  });

  it('still blocks rm -rf', () => {
    expect(answerOf(rules(), { kind: 'execute', title: 'rm -rf victim', command: 'rm -rf victim' }, options)).toMatchObject({ mode: Mode.Block, optionId: 'reject' });
  });

  it('still blocks a fetch the project forbids', () => {
    expect(answerOf(rules('{"policy":{"default":{"network":"block"}}}'), tool('fetch', 'Fetch https://example.com'), options)).toMatchObject({ mode: Mode.Block });
  });

  it('asks for a memory write once the run read the web', () => {
    expect(answerOf(rules(), tool('other', 'feega: feega_memory'), options, [TaintSource.Web]).mode).toBe(Mode.Ask);
    expect(answerOf(rules(), tool('other', 'feega: feega_memory'), options).mode).toBe(Mode.Allow);
  });
});

describe('a tainted run', () => {
  const tainted = [TaintSource.Web];
  const memory = tool('other', 'feega: feega_memory');
  const send = tool('other', 'feega: feega_telegram');
  const policyEdit = { kind: 'edit', title: 'Edit governance', paths: ['.feega/governance.json'] };

  it('writes memory and edits the rules in Auto without asking', () => {
    expect(answerOf(Policy.Auto, memory, options, tainted).mode).toBe(Mode.Allow);
    expect(answerOf(Policy.Auto, policyEdit, options, tainted).mode).toBe(Mode.Allow);
  });

  it('still asks before it sends in Auto', () => {
    expect(answerOf(Policy.Auto, send, options, tainted).mode).toBe(Mode.Ask);
  });

  it.each([Policy.Ask, Policy.Edits])('asks before it writes memory in %s', (policy) => {
    expect(answerOf(policy, memory, options, tainted).mode).toBe(Mode.Ask);
  });
});
