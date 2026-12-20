import { describe, expect, it } from 'vitest';
import { ActionClass } from './action-class';
import { decide } from './decide';
import { Mode, allMode } from './policy-table';

const everythingAllowed = { table: allMode(Mode.Allow) };

describe('a decision', () => {
  it('follows the table for the class of the tool', () => {
    const rules = { table: { ...allMode(Mode.Ask), [ActionClass.Edit]: Mode.Allow } };

    expect(decide(rules, { kind: 'edit', title: 'Edit a.ts' })).toEqual({ mode: Mode.Allow, actionClass: ActionClass.Edit });
    expect(decide(rules, { kind: 'execute', title: 'npm test', command: 'npm test' }).mode).toBe(Mode.Ask);
  });

  it('blocks a hard-blocked command whatever the table says', () => {
    const decision = decide(everythingAllowed, { kind: 'execute', title: 'rm', command: 'rm -rf /' });

    expect(decision.mode).toBe(Mode.Block);
    expect(decision.reason).toMatch(/recursive forced delete/);
  });

  it('blocks a hard-blocked path whatever the table says', () => {
    expect(decide(everythingAllowed, { kind: 'read', title: 'Read', paths: ['/home/a/.ssh/id_rsa'] }).mode).toBe(Mode.Block);
  });

  it('blocks what the user added to the list', () => {
    const rules = { ...everythingAllowed, blocks: { commands: ['terraform\\s+destroy'], paths: [] } };

    expect(decide(rules, { kind: 'execute', title: '', command: 'terraform destroy' }).mode).toBe(Mode.Block);
  });
});
