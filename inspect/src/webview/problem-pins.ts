import type { DesignFinding } from '../host/design-audit/design-audit';
import { DesignSeverity } from '../host/design-audit/design-audit';
import type { Detached } from '@feega/live-edit/detached-buttons';
import { DriftScope, type DriftPlace, type DriftView, type Ignored, type Rect, type Source } from '../messages';
import { sourceOf } from '../personas/review-pins';
import { ReviewStatus, type ReviewNote } from '../personas/reviews';
import type { CopyFinding } from './copy-checks';
import { resolveKey } from './selector-match';
import { RULES, Severity, severityRank, type Issue } from './site-issues';
import { Severity as Friction } from './swarm-scenario';

export enum Origin {
  Check = 'check',
  Persona = 'persona',
  Design = 'design',
  Copy = 'copy',
  Drift = 'drift'
}

export type DriftFix = { scope: DriftScope; token: string; at: DriftPlace };

export type Problem = { id: string; origin: Origin; severity: Severity; from: string; label: string; text: string; src: string | null; places?: string[]; issue?: Issue; note?: ReviewNote; finding?: DesignFinding; copy?: CopyFinding; drift?: DriftFix; button?: Detached; ignored?: boolean };

export type ProblemPin = { id: string; source: Source; severity: Severity; problems: Problem[] };

export type Flags = Record<string, Severity>;

export type Resolved = Record<string, string[]>;

export const placesOf = (problem: Problem): string[] => problem.places ?? (problem.src ? [problem.src] : []);

export const shown = (rect: Rect | null | undefined): rect is Rect => Boolean(rect) && (rect?.width ?? 0) > 0 && (rect?.height ?? 0) > 0;

const SLOT_PREFIX = 'problem:';
const CHECKS = 'Checks';
const DESIGN = 'Impeccable';
const COPY = 'Copy';
const DRIFT = 'Design system';

const FRICTION_SEVERITY: Record<Friction, Severity> = { [Friction.Blocker]: Severity.Error, [Friction.Friction]: Severity.Warning };

const DESIGN_SEVERITY: Record<DesignSeverity, Severity> = { [DesignSeverity.Error]: Severity.Error, [DesignSeverity.Warning]: Severity.Warning };

export const problemSlotOf = (id: string) => `${SLOT_PREFIX}${id}`;

export const problemIdOf = (slot: string): string | null => (slot.startsWith(SLOT_PREFIX) ? slot.slice(SLOT_PREFIX.length) : null);

export const lineKey = (source: Pick<Source, 'file' | 'line'>) => `${source.file}:${source.line}`;

export const issueId = (issue: Issue) => `${issue.kind}|${issue.message}|${issue.src}`;

const designPlaces = (finding: DesignFinding, resolved: Resolved): string[] => (finding.file && finding.line ? [`${finding.file}:${finding.line}`] : finding.selector ? (resolved[resolveKey(finding.selector, finding.snippet)] ?? []) : []);

export const checkProblems = (issues: Issue[]): Problem[] => issues.map((issue) => ({ id: issueId(issue), origin: Origin.Check, severity: issue.severity, from: CHECKS, label: RULES[issue.kind].label, text: issue.message, src: issue.src, issue }));

export const personaProblems = (notes: ReviewNote[], route: string): Problem[] =>
  notes.filter((note) => note.route === route && note.status !== ReviewStatus.Resolved).map((note) => ({ id: note.id, origin: Origin.Persona, severity: FRICTION_SEVERITY[note.severity], from: `Persona ${note.persona}`, label: 'Review note', text: note.text, src: note.source ?? null, note }));

export const designProblems = (findings: DesignFinding[], resolved: Resolved): Problem[] =>
  findings.map((finding) => ({ id: `design|${finding.rule}|${finding.file}|${finding.line}|${finding.selector}`, origin: Origin.Design, severity: DESIGN_SEVERITY[finding.severity], from: DESIGN, label: finding.name, text: finding.description, src: designPlaces(finding, resolved)[0] ?? null, places: designPlaces(finding, resolved), finding }));

export const SOURCE_LABEL: Record<Origin, string> = { [Origin.Check]: CHECKS, [Origin.Persona]: 'Personas', [Origin.Design]: DESIGN, [Origin.Copy]: COPY, [Origin.Drift]: DRIFT };

export const SOURCES = Object.values(Origin);

export enum BadgeVisibility {
  Shown = 'shown',
  Hidden = 'hidden'
}

export const onPage = (problems: Problem[], sources: Origin[], visibility: BadgeVisibility): Problem[] => (visibility === BadgeVisibility.Hidden ? [] : problems.filter((one) => sources.includes(one.origin)));

const DRIFT_LABEL: Record<DriftScope, string> = { [DriftScope.Colour]: 'Unlinked colour', [DriftScope.Text]: 'Hand-set text style', [DriftScope.Scale]: 'Off the scale' };

const driftPlaces = (place: DriftPlace & { selector?: string }, resolved: Resolved): string[] => (place.selector ? (resolved[resolveKey(place.selector)] ?? []) : [`${place.file}:${place.line}:${place.col}`]);

export function driftProblems(scope: DriftScope, view: DriftView | null, resolved: Resolved): Problem[] {
  return (view?.styles ?? []).flatMap((style) =>
    style.occurrences.map((one) => ({
      id: `drift|${scope}|${one.file}|${one.line}|${one.col}`,
      origin: Origin.Drift,
      severity: Severity.Warning,
      from: DRIFT,
      label: DRIFT_LABEL[scope],
      text: `${one.literal} should be ${one.replacement}`,
      src: driftPlaces(one, resolved)[0] ?? null,
      places: driftPlaces(one, resolved),
      drift: { scope, token: style.token, at: { file: one.file, line: one.line, col: one.col } }
    }))
  );
}

export const ignoredEntry = (problem: Problem): Ignored => ({ id: problem.id, text: problem.text });

export function splitIgnored(problems: Problem[], entries: Ignored[]): { live: Problem[]; ignored: Problem[] } {
  const ids = new Set(entries.map((entry) => entry.id));

  return {
    live: problems.filter((one) => !ids.has(one.id)),
    ignored: problems.filter((one) => ids.has(one.id)).map((one) => ({ ...one, ignored: true }))
  };
}

export const driftIgnoredProblems = (scope: DriftScope, view: DriftView | null): Problem[] =>
  (view?.styles ?? []).flatMap((style) =>
    style.excepted.map((one) => ({
      id: `drift|${scope}|${one.file}|${one.line}|${one.col}`,
      origin: Origin.Drift,
      severity: Severity.Warning,
      from: DRIFT,
      label: DRIFT_LABEL[scope],
      text: `${one.literal} should be ${one.replacement}`,
      src: `${one.file}:${one.line}:${one.col}`,
      ignored: true,
      drift: { scope, token: style.token, at: { file: one.file, line: one.line, col: one.col } }
    }))
  );

export const buttonProblems = (detached: Detached[]): Problem[] =>
  detached.map((one) => ({ id: `button|${one.file}|${one.line}|${one.col}`, origin: Origin.Drift, severity: Severity.Warning, from: DRIFT, label: 'Detached button', text: `<${one.tag}> "${one.label}" does not use the shared Button`, src: `${one.file}:${one.line}:${one.col}`, button: one }));

export const selectorsOf = (view: DriftView | null): string[] => (view?.styles ?? []).flatMap((style) => style.occurrences.flatMap((one) => (one.selector ? [one.selector] : [])));

export const copyProblems = (findings: CopyFinding[]): Problem[] => findings.map((found) => ({ id: `copy|${found.rule}|${found.at}`, origin: Origin.Copy, severity: found.severity, from: COPY, label: found.label, text: found.message, src: found.at, copy: found }));

export function problemPins(problems: Problem[]): ProblemPin[] {
  const pins = new Map<string, ProblemPin>();
  for (const problem of problems) {
    if (problem.origin === Origin.Persona) {
      continue;
    }
    for (const place of placesOf(problem)) {
      const source = sourceOf(place);
      if (!source) {
        continue;
      }
      const key = `${lineKey(source)}:${source.col}`;
      const pin = pins.get(key) ?? { id: key, source, severity: problem.severity, problems: [] };
      pin.problems = worstFirst([...pin.problems, problem]);
      pin.severity = pin.problems[0].severity;
      pins.set(key, pin);
    }
  }

  return [...pins.values()];
}

export function flagsOf(problems: Problem[]): Flags {
  const flags: Flags = {};
  for (const problem of problems) {
    for (const place of placesOf(problem)) {
      const source = sourceOf(place);
      if (!source) {
        continue;
      }
      const key = lineKey(source);
      flags[key] = flags[key] === undefined || severityRank(problem.severity) > severityRank(flags[key]) ? problem.severity : flags[key];
    }
  }

  return flags;
}

export function problemsAt(source: Pick<Source, 'file' | 'line'>, problems: Problem[]): Problem[] {
  const here = lineKey(source);

  return problems.filter((problem) => placesOf(problem).some((place) => {
    const found = sourceOf(place);

    return found !== null && lineKey(found) === here;
  }));
}

export const worstFirst = (problems: Problem[]): Problem[] => [...problems].sort((a, b) => severityRank(b.severity) - severityRank(a.severity));

export enum Level {
  High = 'high',
  Medium = 'medium',
  Low = 'low'
}

export const LEVEL_LABEL: Record<Level, string> = { [Level.High]: 'High', [Level.Medium]: 'Medium', [Level.Low]: 'Low' };

export const LEVEL_SCORE: Record<Level, number> = { [Level.High]: 3, [Level.Medium]: 2, [Level.Low]: 1 };

export const SCORE_MAX = LEVEL_SCORE[Level.High];

const SEVERITY_LEVEL: Record<Severity, Level> = { [Severity.Error]: Level.High, [Severity.Warning]: Level.Medium, [Severity.Info]: Level.Low };

const RULE_LEVEL: Record<string, Level> = {
  [`${Origin.Drift}|${DRIFT_LABEL[DriftScope.Colour]}`]: Level.Low,
  [`${Origin.Drift}|${DRIFT_LABEL[DriftScope.Text]}`]: Level.Low,
  [`${Origin.Drift}|${DRIFT_LABEL[DriftScope.Scale]}`]: Level.Low,
  [`${Origin.Drift}|Detached button`]: Level.Low
};

export const levelOf = (problem: Problem): Level => RULE_LEVEL[`${problem.origin}|${problem.label}`] ?? SEVERITY_LEVEL[problem.severity];
