import { describe, expect, it } from 'vitest';
import { ProposalState, type Proposal } from '../host/proposals/proposal';
import { chosenLabel, choiceLine, peekLine, versionsOf } from './phone-versions';

const proposal = (id: string, over: Partial<Proposal> = {}): Proposal => ({
  id,
  agent: 'designer',
  project: 'site',
  route: '/',
  line: 'Edited +page.svelte',
  variant: `v-${id}`,
  signal: { kind: 'chat-edit', fingerprint: id },
  state: ProposalState.Ready,
  at: `2026-12-23T10:0${id}:00Z`,
  ...over
});

describe('versionsOf', () => {
  it('keeps the ready versions of this page, newest first, two at most', () => {
    const list = [proposal('1'), proposal('2'), proposal('3'), proposal('4', { route: '/about' })];

    expect(versionsOf(list, '/').map((one) => one.id)).toEqual(['3', '2']);
  });

  it('leaves out failed, decided and data proposals', () => {
    const list = [proposal('1', { state: ProposalState.Failed }), proposal('2', { state: ProposalState.Accepted }), proposal('3', { data: { finding: 'f', view: 'v', files: [] } }), proposal('4')];

    expect(versionsOf(list, '/').map((one) => one.id)).toEqual(['4']);
  });

  it('names a version in words, never by file', () => {
    expect(versionsOf([proposal('1', { line: 'Edited +page.svelte' })], '/')[0].name).toBe('home');
    expect(versionsOf([proposal('1', { line: 'Edited 3 files' })], '/')[0].name).toBe('3 files');
  });
});

describe('words', () => {
  it('says what to do with two versions and with one', () => {
    expect(choiceLine(2)).toBe('Done, two ways. Pick one, or keep yours.');
    expect(choiceLine(1)).toBe('Done. Use it, or keep yours.');
  });

  it('says which one the button takes', () => {
    expect(chosenLabel({ count: 2, seen: null })).toBe('use the first');
    expect(chosenLabel({ count: 2, seen: 1 })).toBe('use the second');
    expect(chosenLabel({ count: 1, seen: null })).toBe('use this');
  });

  it('tells in the pill how many are ready', () => {
    expect(peekLine(2)).toBe('Two new versions are ready');
    expect(peekLine(1)).toBe('A new version is ready');
  });
});
