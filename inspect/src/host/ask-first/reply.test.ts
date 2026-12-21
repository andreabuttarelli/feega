import { describe, expect, it } from 'vitest';
import { Verdict, verdictOf } from './reply';

describe('reading the answer to a proposal', () => {
  it.each(['yes', 'Yes!', 'sì', 'si', 'go', 'Go ahead', 'ok', 'do it', 'yes please', 'vai', 'fallo', 'certo'])('%s means yes', (text) => {
    expect(verdictOf(text)).toBe(Verdict.Yes);
  });

  it.each(['no', 'No.', 'nope', 'no thanks', 'non farlo', 'no grazie', 'stop'])('%s means no', (text) => {
    expect(verdictOf(text)).toBe(Verdict.No);
  });

  it.each(['later', 'not now', 'dopo', 'più tardi', 'ora no'])('%s means later', (text) => {
    expect(verdictOf(text)).toBe(Verdict.Later);
  });

  it.each(['only the first', 'yes but skip the blues', 'what is wrong with the header?', 'fix the first one only'])('%s is left to the agent', (text) => {
    expect(verdictOf(text)).toBe(Verdict.Other);
  });
});
