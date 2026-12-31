import { describe, expect, it } from 'vitest';
import { GateAction, Where, phoneGate } from './phone-gate';

const FORBIDDEN = /coding agent|machine|login|checkout|\+page/i;

describe('phoneGate', () => {
  it('has nothing to say when your agent can answer', () => {
    expect(phoneGate({ where: Where.Computer, noAgent: false, outOfCredits: false })).toBeNull();
  });

  it('leaves a computer with no agent to the list of providers', () => {
    expect(phoneGate({ where: Where.Computer, noAgent: true, outOfCredits: false })).toBeNull();
    expect(phoneGate({ where: Where.Computer, noAgent: true, outOfCredits: true })).toBeNull();
  });

  it('says the cloud cannot answer yet and points to editing by touch', () => {
    expect(phoneGate({ where: Where.Cloud, noAgent: true, outOfCredits: false })).toEqual({
      title: "Your agent can't answer here yet",
      line: 'Meanwhile you can edit by touch.',
      button: { label: 'edit by touch', action: GateAction.Edit }
    });
  });

  it('says the credits are used', () => {
    expect(phoneGate({ where: Where.Cloud, noAgent: false, outOfCredits: true })).toEqual({
      title: "You used this month's credits",
      line: 'Add credits to keep going. Your message is kept.',
      button: { label: 'add credits', action: GateAction.Credits }
    });
  });

  it('puts the credits before a missing agent', () => {
    expect(phoneGate({ where: Where.Cloud, noAgent: true, outOfCredits: true })?.button.action).toBe(GateAction.Credits);
  });

  it('never uses the old words', () => {
    for (const facts of [{ noAgent: true, outOfCredits: false }, { noAgent: false, outOfCredits: true }]) {
      const gate = phoneGate({ where: Where.Cloud, ...facts })!;
      expect(`${gate.title} ${gate.line} ${gate.button.label}`).not.toMatch(FORBIDDEN);
    }
  });
});
