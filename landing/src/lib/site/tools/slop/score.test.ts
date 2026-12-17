import { describe, expect, it } from 'vitest';
import { bandOf, BANDS, groupFindings, groupScores, humanScoreOf, scoreOf, toFindings } from './score';
import { Group, RULES, Severity } from './rules';

const ids = (...list: string[]) => list.map((id) => ({ id, snippets: ['x'] }));

describe('scoring', () => {
  it('is zero when nothing fires', () => {
    expect(scoreOf([])).toBe(0);
  });

  it('adds the weight of each rule that fired, once', () => {
    const weight = (id: string) => RULES.find((r) => r.id === id)!.weight;
    const hits = [{ id: 'em-dash', snippets: ['a', 'b', 'c'] }];

    expect(scoreOf(hits)).toBe(weight('em-dash'));
  });

  it('caps at 100', () => {
    expect(scoreOf(RULES.map((r) => ({ id: r.id, snippets: ['x'] })))).toBe(100);
  });

  it('weighs a blocker above a minor tell', () => {
    expect(scoreOf(ids('purple-gradient'))).toBeGreaterThan(scoreOf(ids('colon-headlines')));
  });

  it('rewards fewer tells with a lower score', () => {
    expect(scoreOf(ids('em-dash'))).toBeLessThan(scoreOf(ids('em-dash', 'stock-words', 'purple-gradient')));
  });
});

describe('the registry', () => {
  it('has unique ids', () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
  });

  it('weighs higher severity at least as much as lower severity, on average', () => {
    const mean = (s: Severity) => {
      const own = RULES.filter((r) => r.severity === s);
      return own.reduce((sum, r) => sum + r.weight, 0) / own.length;
    };

    expect(mean(Severity.Blocker)).toBeGreaterThan(mean(Severity.Major));
    expect(mean(Severity.Major)).toBeGreaterThan(mean(Severity.Minor));
  });

  it('covers copy, visual and design system', () => {
    expect(new Set(RULES.map((r) => r.group))).toEqual(new Set([Group.Copy, Group.Visual, Group.System]));
  });
});

describe('findings', () => {
  it('carry the reason, the fix, the quote and the sources', () => {
    const [finding] = toFindings([{ id: 'stock-words', snippets: ['unlock seamless', 'robust', 'elevate'] }]);

    expect(finding.title).toBe('stock AI vocabulary');
    expect(finding.why).toMatch(/seamless/);
    expect(finding.fix.length).toBeGreaterThan(10);
    expect(finding.quote).toBe('unlock seamless');
    expect(finding.count).toBe(3);
    expect(finding.sources.map((s) => s.key)).toEqual(['S2', 'S4']);
  });

  it('come out worst first and grouped', () => {
    const findings = toFindings(ids('colon-headlines', 'purple-gradient', 'em-dash'));
    const grouped = groupFindings(findings);

    expect(findings.map((f) => f.id)).toEqual(['purple-gradient', 'em-dash', 'colon-headlines']);
    expect(grouped.map((g) => g.group)).toEqual([Group.Copy, Group.Visual]);
    expect(grouped.find((g) => g.group === Group.Copy)!.findings.map((f) => f.id)).toEqual(['em-dash', 'colon-headlines']);
  });
});

describe('bands', () => {
  it('name every score from 0 to 100', () => {
    for (let score = 0; score <= 100; score++) {
      expect(bandOf(score), String(score)).toBeDefined();
    }
    expect(BANDS.length).toBeGreaterThan(2);
  });

  it('call a clean page human and a heavy one slop', () => {
    expect(bandOf(0).label).toMatch(/human/);
    expect(bandOf(100).label).toMatch(/slop/);
  });
});

describe('the instant score, higher is better', () => {
  it('is 100 when nothing fires and falls as tells are found', () => {
    expect(humanScoreOf([])).toBe(100);
    expect(humanScoreOf(ids('purple-gradient'))).toBe(100 - scoreOf(ids('purple-gradient')));
    expect(humanScoreOf(RULES.map((r) => ({ id: r.id, snippets: ['x'] })))).toBe(0);
  });

  it('scores each group on its own and keeps the group order', () => {
    const copyRule = RULES.find((r) => r.group === Group.Copy)!;
    const scores = groupScores([{ id: copyRule.id, snippets: ['x'] }]);

    expect(scores.map((s) => s.group)).toEqual([Group.Copy, Group.Visual, Group.System]);
    expect(scores[0].score).toBe(100 - copyRule.weight);
    expect(scores[1].score).toBe(100);
    expect(scores[2].score).toBe(100);
  });
});
