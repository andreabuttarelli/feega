import { SOURCES, type Source } from './sources';
import { Group, RULES, Severity, type Rule } from './rules';

export type Hit = { readonly id: string; readonly snippets: readonly string[] };

export type Finding = {
  readonly id: string;
  readonly group: Group;
  readonly severity: Severity;
  readonly title: string;
  readonly why: string;
  readonly fix: string;
  readonly catalog: string;
  readonly quote: string;
  readonly count: number;
  readonly sources: readonly Source[];
};

export type Grouped = { readonly group: Group; readonly findings: readonly Finding[] };

const MAX_SCORE = 100;
export const GROUP_ORDER: readonly Group[] = [Group.Copy, Group.Visual, Group.System];

const byId = new Map<string, Rule>(RULES.map((rule) => [rule.id, rule]));

export const scoreOf = (hits: readonly Hit[]): number =>
  Math.min(MAX_SCORE, hits.reduce((sum, hit) => sum + (byId.get(hit.id)?.weight ?? 0), 0));

export const humanScoreOf = (hits: readonly Hit[]): number => MAX_SCORE - scoreOf(hits);

export const groupScores = (hits: readonly Hit[]): { readonly group: Group; readonly score: number }[] =>
  GROUP_ORDER.map((group) => ({ group, score: humanScoreOf(hits.filter((hit) => byId.get(hit.id)?.group === group)) }));

export function toFindings(hits: readonly Hit[]): Finding[] {
  return hits
    .flatMap((hit): Finding[] => {
      const rule = byId.get(hit.id);
      if (!rule || hit.snippets.length === 0) {
        return [];
      }

      return [
        {
          id: rule.id,
          group: rule.group,
          severity: rule.severity,
          title: rule.title,
          why: rule.why,
          fix: rule.fix,
          catalog: rule.catalog,
          quote: hit.snippets[0],
          count: hit.snippets.length,
          sources: rule.sources.flatMap((key) => SOURCES[key] ?? [])
        }
      ];
    })
    .sort((a, b) => b.severity - a.severity || (byId.get(b.id)?.weight ?? 0) - (byId.get(a.id)?.weight ?? 0));
}

export const groupFindings = (findings: readonly Finding[]): Grouped[] =>
  GROUP_ORDER.map((group) => ({ group, findings: findings.filter((f) => f.group === group) })).filter((g) => g.findings.length > 0);

export type Band = { readonly from: number; readonly label: string; readonly line: string };

export const BANDS: readonly Band[] = [
  { from: 75, label: 'peak slop', line: 'This page looks machine-made from top to bottom.' },
  { from: 50, label: 'reads AI-made', line: 'Several clear tells. Most visitors will notice.' },
  { from: 25, label: 'a few tells', line: 'Mostly human, with some defaults showing through.' },
  { from: 0, label: 'reads human', line: 'Few or none of the usual tells.' }
];

export const bandOf = (score: number): Band => BANDS.find((band) => score >= band.from) ?? BANDS[BANDS.length - 1];
