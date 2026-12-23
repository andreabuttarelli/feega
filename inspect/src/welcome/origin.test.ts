import { Kind } from '@feega/live-edit/import-kinds';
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

  it('says in one line what came in, by kind', () => {
    expect(arrivedLine([Kind.Color, Kind.Color])).toBe('2 colours came in from Figma.');
    expect(arrivedLine([Kind.Color])).toBe('1 colour came in from Figma.');
    expect(arrivedLine([...Array(12).fill(Kind.Color), ...Array(4).fill(Kind.Font), ...Array(4).fill(Kind.Size), Kind.Shadow, Kind.Shadow])).toBe('12 colours, 4 text styles and 2 shadows came in from Figma.');
    expect(arrivedLine([Kind.Font, Kind.Radius])).toBe('1 text style and 1 radius came in from Figma.');
  });
});
