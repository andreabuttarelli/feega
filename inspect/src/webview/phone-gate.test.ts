import { describe, expect, it } from 'vitest';
import { GateAction, Where, phoneGate } from './phone-gate';

const FORBIDDEN = /coding agent|machine|login|checkout|\+page/i;

describe('phoneGate', () => {
  it('has nothing to say when Feego can answer', () => {
    expect(phoneGate({ where: Where.Computer, noAgent: false, outOfCredits: false })).toBeNull();
  });

  it('asks the computer for a hand when it has no agent', () => {
    expect(phoneGate({ where: Where.Computer, noAgent: true, outOfCredits: false })).toEqual({
      title: 'Feego needs a hand from your computer',
      line: 'Connect Claude or ChatGPT on your computer, then come back.',
      button: { label: 'how to do it', action: GateAction.Help }
    });
  });

  it('says the cloud cannot answer yet and points to editing by touch', () => {
    expect(phoneGate({ where: Where.Cloud, noAgent: true, outOfCredits: false })).toEqual({
      title: "Feego can't answer here yet",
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
    expect(phoneGate({ where: Where.Computer, noAgent: true, outOfCredits: true })?.button.action).toBe(GateAction.Credits);
  });

  it('never uses the old words', () => {
    for (const where of Object.values(Where)) {
      for (const [noAgent, outOfCredits] of [[true, false], [false, true]]) {
        const gate = phoneGate({ where, noAgent, outOfCredits })!;
        expect(`${gate.title} ${gate.line} ${gate.button.label}`).not.toMatch(FORBIDDEN);
      }
    }
  });
});
