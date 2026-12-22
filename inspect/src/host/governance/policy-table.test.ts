import { describe, expect, it } from 'vitest';
import { ActionClass } from './action-class';
import { Mode, allMode, tableOf } from './policy-table';

const base = { ...allMode(Mode.Ask), [ActionClass.Read]: Mode.Allow };

describe('the policy table', () => {
  it('answers every class', () => {
    expect(Object.keys(tableOf(base, {}, undefined)).sort()).toEqual(Object.values(ActionClass).sort());
  });

  it('lets the project default replace the base', () => {
    const table = tableOf(base, { [ActionClass.Edit]: Mode.Allow }, undefined);

    expect(table[ActionClass.Edit]).toBe(Mode.Allow);
    expect(table[ActionClass.Run]).toBe(Mode.Ask);
  });

  it('lets an agent replace the project default', () => {
    const table = tableOf(base, { [ActionClass.Run]: Mode.Allow }, { [ActionClass.Run]: Mode.Block });

    expect(table[ActionClass.Run]).toBe(Mode.Block);
  });

  it('never allows an agent to approve', () => {
    expect(tableOf(allMode(Mode.Allow), { [ActionClass.Approve]: Mode.Allow }, { [ActionClass.Approve]: Mode.Ask })[ActionClass.Approve]).toBe(Mode.Block);
  });
});
