import { describe, expect, it } from 'vitest';
import { ActionClass } from './action-class';
import { EMPTY_GOVERNANCE, parseGovernance, rulesFor } from './config';
import { Mode, allMode } from './policy-table';
import { DEFAULT_LIMITS } from './spend';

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

  it('keeps the daily caps and falls back to the project default', () => {
    const parsed = parseGovernance(JSON.stringify({ limits: { agents: { claude: { runs: 5, tokens: 100000 } }, routines: { wake: { runs: 'many', tokens: 9 } } } }));

    expect(parsed.limits.agents.claude).toEqual({ runs: 5, tokens: 100000 });
    expect(parsed.limits.routines.wake).toEqual({ tokens: 9 });
    expect(parsed.limits.project).toEqual(DEFAULT_LIMITS.project);
  });

  it('lets the project cap be raised', () => {
    expect(parseGovernance(JSON.stringify({ limits: { project: { runs: 10 } } })).limits.project).toEqual({ runs: 10 });
  });

  it('expires approvals after thirty minutes unless told otherwise', () => {
    expect(parseGovernance('{}').approvals.expiryMs).toBe(30 * 60_000);
    expect(parseGovernance(JSON.stringify({ approvals: { expiryMinutes: 5 } })).approvals.expiryMs).toBe(5 * 60_000);
    expect(parseGovernance(JSON.stringify({ approvals: { expiryMinutes: -1 } })).approvals.expiryMs).toBe(30 * 60_000);
  });

  it('keeps the auto-reviewer off unless asked', () => {
    expect(parseGovernance('{}').autoReview).toBe(false);
    expect(parseGovernance(JSON.stringify({ autoReview: true })).autoReview).toBe(true);
    expect(rulesFor(parseGovernance('{}'), allMode(Mode.Ask), 'claude').review).toBe(false);
  });

  it('tightens the table the person picked, for the project or for one agent', () => {
    const parsed = parseGovernance(JSON.stringify({ policy: { default: { edit: 'ask' }, agents: { codex: { edit: 'block' } } } }));
    const base = allMode(Mode.Allow);

    expect(rulesFor(parsed, base, 'claude').table[ActionClass.Edit]).toBe(Mode.Ask);
    expect(rulesFor(parsed, base, 'codex').table[ActionClass.Edit]).toBe(Mode.Block);
    expect(rulesFor(parsed, base, 'codex').table[ActionClass.Run]).toBe(Mode.Allow);
  });

  it('never loosens what the person picked, whatever the project file says', () => {
    const parsed = parseGovernance(JSON.stringify({ policy: { default: { run: 'allow' }, agents: { claude: { edit: 'allow', run: 'allow' } } } }));
    const table = rulesFor(parsed, allMode(Mode.Ask), 'claude').table;

    expect(table[ActionClass.Run]).toBe(Mode.Ask);
    expect(table[ActionClass.Edit]).toBe(Mode.Ask);
  });
});
