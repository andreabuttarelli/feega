import { describe, expect, it } from 'vitest';
import { ActionClass } from './action-class';
import { EMPTY_GOVERNANCE, parseGovernance, rulesFor } from './config';
import { Mode, allMode } from './policy-table';

describe('the governance file', () => {
  it('is empty when there is nothing to read', () => {
    expect(parseGovernance('')).toEqual(EMPTY_GOVERNANCE);
    expect(parseGovernance('not json')).toEqual(EMPTY_GOVERNANCE);
  });

  it('keeps the project defaults and the per-agent rows', () => {
    const parsed = parseGovernance(JSON.stringify({ policy: { default: { run: 'ask' }, agents: { claude: { run: 'allow' } } } }));

    expect(parsed.policy.default).toEqual({ [ActionClass.Run]: Mode.Ask });
    expect(parsed.policy.agents.claude).toEqual({ [ActionClass.Run]: Mode.Allow });
  });

  it('drops classes and modes it does not know', () => {
    const parsed = parseGovernance(JSON.stringify({ policy: { default: { run: 'yolo', teleport: 'allow', edit: 'block' } } }));

    expect(parsed.policy.default).toEqual({ [ActionClass.Edit]: Mode.Block });
  });

  it('keeps the commands and paths the user blocks', () => {
    const parsed = parseGovernance(JSON.stringify({ blocks: { commands: ['terraform\\s+destroy', 7], paths: ['secrets/**'] } }));

    expect(parsed.blocks).toEqual({ commands: ['terraform\\s+destroy'], paths: ['secrets/**'] });
    expect(rulesFor(parsed, allMode(Mode.Ask), 'claude').blocks).toEqual(parsed.blocks);
  });

  it('resolves the rules of one agent over a base table', () => {
    const parsed = parseGovernance(JSON.stringify({ policy: { default: { edit: 'allow' }, agents: { codex: { edit: 'block' } } } }));
    const base = allMode(Mode.Ask);

    expect(rulesFor(parsed, base, 'claude').table[ActionClass.Edit]).toBe(Mode.Allow);
    expect(rulesFor(parsed, base, 'codex').table[ActionClass.Edit]).toBe(Mode.Block);
    expect(rulesFor(parsed, base, 'codex').table[ActionClass.Run]).toBe(Mode.Ask);
  });
});
