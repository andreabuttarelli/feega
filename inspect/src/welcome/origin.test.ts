import { describe, expect, it } from 'vitest';
import { Lead, ORIGINS, Origin, arrivedLine, originDue } from './origin';

const none = { figmaTokens: false, team: false, asked: false };

describe('the second question', () => {
  it('shows for a project with nothing from Figma and no team', () => {
    expect(originDue(none)).toBe(true);
  });

  it('is skipped when tokens came from Figma, when a team exists, and once asked', () => {
    expect(originDue({ ...none, figmaTokens: true })).toBe(false);
    expect(originDue({ ...none, team: true })).toBe(false);
    expect(originDue({ ...none, asked: true })).toBe(false);
  });

  it('sends Figma to the import and the code on with the first answer', () => {
    expect(ORIGINS[Origin.Figma].lead).toBe(Lead.Import);
    expect(ORIGINS[Origin.Code].lead).toBe(Lead.Go);
  });

  it('says in one line what came in', () => {
    expect(arrivedLine(1)).toBe('1 token came in from Figma.');
    expect(arrivedLine(14)).toBe('14 tokens came in from Figma.');
  });
});
