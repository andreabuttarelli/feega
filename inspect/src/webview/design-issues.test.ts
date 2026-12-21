import { describe, expect, it } from 'vitest';
import { designIssues, type DesignFacts } from './design-issues';
import { IssueKind, RULES, Group, Severity, mergeIssues } from './site-issues';

const none: DesignFacts = { titles: [], crowded: [], fonts: [], sizes: [], slop: [], noAlt: [], smallTargets: [] };

describe('designIssues', () => {
  it('is silent on a page that follows the rules', () => {
    expect(designIssues({ ...none, titles: [{ src: null, words: 6, text: 'Ship faster' }], fonts: ['inter'], sizes: [14, 16, 24, 48] })).toEqual([]);
  });

  it('flags an element that grows with the screen height as an error, first', () => {
    const issues = designIssues({ ...none, smallTargets: [{ src: null, text: 'Login', w: 80, h: 24 }], viewportTied: [{ src: 'src/lib/Hero.svelte:4:1', tag: 'section', growth: 400 }] });
    const [first] = mergeIssues([issues]);

    expect(first).toMatchObject({ kind: IssueKind.ViewportTied, severity: Severity.Error, src: 'src/lib/Hero.svelte:4:1' });
    expect(first.message).toMatch(/<section>/);
    expect(first.message).toMatch(/canvas/);
    expect(first.message).toMatch(/max-height/);
    expect(first.message).toMatch(/vh\/svh\/dvh/);
  });

  it('explains why a long main title hurts', () => {
    const [issue] = designIssues({ ...none, titles: [{ src: 'src/Hero.tsx:3:5', words: 15, text: 'The all in one…' }] });

    expect(issue).toMatchObject({ kind: IssueKind.TitleLong, src: 'src/Hero.tsx:3:5' });
    expect(issue.message).toContain('15 words');
    expect(issue.message).toMatch(/under 10/);
  });

  it('flags several primary buttons in one section', () => {
    expect(designIssues({ ...none, crowded: [{ src: 'src/Hero.tsx:1:1', count: 3 }] })[0]).toMatchObject({ kind: IssueKind.PrimaryCrowd, src: 'src/Hero.tsx:1:1' });
  });

  it('flags too many fonts and too many text sizes', () => {
    const kinds = designIssues({ ...none, fonts: ['a', 'b', 'c'], sizes: [10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 28] }).map((issue) => issue.kind);

    expect(kinds).toEqual(expect.arrayContaining([IssueKind.FontsMany, IssueKind.SizesMany]));
  });

  it('names the filler words it found', () => {
    expect(designIssues({ ...none, slop: [{ src: 'src/A.tsx:9:1', words: ['innovative', 'seamless'], text: 'x' }] })[0].message).toContain('innovative, seamless');
  });

  it('covers missing alt text and small tap targets', () => {
    const kinds = designIssues({ ...none, noAlt: ['src/A.tsx:1:1'], smallTargets: [{ src: null, text: 'Login', w: 80, h: 24 }] }).map((issue) => issue.kind);

    expect(kinds).toEqual([IssueKind.ImageNoAlt, IssueKind.TapSmall]);
  });

  it('files every design kind under the Design group, never as an error', () => {
    for (const kind of [IssueKind.TitleLong, IssueKind.PrimaryCrowd, IssueKind.FontsMany, IssueKind.SizesMany, IssueKind.CopySlop, IssueKind.ImageNoAlt, IssueKind.TapSmall]) {
      expect(RULES[kind].group).toBe(Group.Design);
      expect(RULES[kind].severity).not.toBe(Severity.Error);
    }
  });
});
