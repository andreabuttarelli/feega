import { pageFromDom } from './domPage';
import * as m from './measure';
import { clutter, craft, gate } from './craft';
import { collectMetrics } from './metrics';
import { letterOf } from './letter';
import { scan } from './scan';
import './layoutRules';
import { SLOP_EXTRA_COUNT, allDefs, runRules, slopExtras, type Ctx } from './rules';
import { RULES } from './slop/rules';
import { bandOf, scoreOf, toFindings } from './slop/score';
import type { Category, CategoryId, Check, Finding, Grade } from './types';

const WEIGHTS: Record<CategoryId, { label: string; weight: number }> = {
  typography: { label: 'Typography', weight: 9 },
  colour: { label: 'Colour', weight: 7 },
  spacing: { label: 'Spacing & layout', weight: 8 },
  hierarchy: { label: 'Hierarchy', weight: 8 },
  consistency: { label: 'Consistency', weight: 5 },
  accessibility: { label: 'Accessibility', weight: 8 },
  layout: { label: 'Layout & composition', weight: 8 },
  sections: { label: 'Section mix', weight: 8 },
  copy: { label: 'Copy & clarity', weight: 8 },
  slop: { label: 'AI slop', weight: 30 },
  craft: { label: 'Craft', weight: 25 },
  clutter: { label: 'Clutter & defaults', weight: 25 }
};

const TOP = 3;
const MAX_FINDINGS = 8;
const BASE_RULES: Record<CategoryId, number> = { typography: 6, colour: 2, spacing: 4, hierarchy: 7, consistency: 4, accessibility: 5, layout: 0, sections: 0, copy: 0, slop: RULES.length, craft: 7, clutter: 10 };
const SLOP_SAFE = 75;
const SLOP_FLOOR = 0.2;
const SLOP_CURVE = 0.9;

export const slopFactor = (slop: number): number => (slop >= SLOP_SAFE ? 1 : Math.max(SLOP_FLOOR, (slop / SLOP_SAFE) ** SLOP_CURVE));

function fromChecks(id: CategoryId, checks: readonly Check[], extra: number): Category {
  const penalty = checks.reduce((s, c) => s + c.penalty, 0);
  const worst = [...checks].filter((c) => c.penalty > 0).sort((a, b) => b.penalty - a.penalty);
  const all = checks.flatMap((c) => c.findings).sort((a, b) => b.penalty - a.penalty);
  const findings: Finding[] = all.slice(0, MAX_FINDINGS);
  const flagged = all.filter((f) => f.penalty > 0).length;
  const total = BASE_RULES[id] + extra;
  const reason = worst.length ? worst.slice(0, 2).map((c) => c.note).join('; ') : checks.slice(0, 2).map((c) => c.note).join('; ');

  return { id, ...WEIGHTS[id], score: Math.max(0, Math.round(100 - penalty)), reason, findings, rules: { total, flagged: Math.min(total, flagged) } };
}

function slopCategory(doc: Document, extraCss: readonly string[], ctx: Ctx): Category {
  const page = pageFromDom(doc, extraCss);
  const hits = RULES.map((rule) => ({ id: rule.id, snippets: rule.detect(page) })).filter((h) => h.snippets.length > 0);
  const found = slopExtras(ctx);
  const raw = Math.min(100, scoreOf(hits) + found.reduce((t, f) => t + f.weight, 0));
  const findings = [
    ...toFindings(hits).map((f): Finding => ({ title: f.title, selector: `${f.id} · ${f.catalog}`, value: `${f.quote}${f.count > 1 ? ` (+${f.count - 1} more)` : ''}`, why: f.why, fix: f.fix, penalty: 0 })),
    ...found.map((f): Finding => ({ title: f.title, selector: f.selector, value: f.value, why: f.why, fix: f.fix, penalty: 0 }))
  ].slice(0, MAX_FINDINGS);
  const total = RULES.length + SLOP_EXTRA_COUNT;

  return { id: 'slop', ...WEIGHTS.slop, score: 100 - raw, reason: `${bandOf(raw).label}, ${hits.length + found.length} tell${hits.length + found.length === 1 ? '' : 's'} found (feega.app slop score ${raw}/100)`, findings, rules: { total, flagged: hits.length + found.length } };
}

const EASE_LOG = 0.6;
const MAX_PAGE_FACTOR = 10;
const EMPTY: Check = { penalty: 0, note: 'not measured', findings: [] };

const easedBy = (pageH: number, viewportH: number) => 1 / (1 + EASE_LOG * Math.log2(Math.min(MAX_PAGE_FACTOR, Math.max(1, pageH / viewportH))));
const ease = (c: Check, k: number): Check => ({ ...c, penalty: c.penalty * k, findings: c.findings.map((f) => ({ ...f, penalty: f.penalty * k })) });

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function gradePage(doc: Document, extraCss: readonly string[]): Grade {
  const nodes = scan(doc);
  const viewport = doc.documentElement.clientWidth;
  const viewportH = window.innerHeight;
  const pageH = doc.documentElement.scrollHeight;
  const k = easedBy(pageH, viewportH);
  const e = (fn: () => Check, ease1 = true) => {
    const c = safe(fn, EMPTY);
    return ease1 ? ease(c, k) : c;
  };

  const metrics = safe(() => collectMetrics(nodes, doc, viewport, viewportH), undefined);
  const craftCheck = metrics ? craft(metrics) : EMPTY;
  const clutterCheck = metrics ? clutter(metrics, nodes.length) : EMPTY;

  const ctx: Ctx = { nodes, doc, viewport, viewportH, byEl: new Map(nodes.map((n) => [n.el, n])) };
  const extra = (id: CategoryId): Check => safe(() => runRules(id, ctx).check, EMPTY);
  const count = (id: CategoryId) => allDefs().filter((d) => d.category === id).length;

  const categories: Category[] = [
    fromChecks('typography', [e(() => m.fontFamilies(nodes)), e(() => m.typeScale(nodes)), e(() => m.lineLength(nodes), false), e(() => m.lineHeight(nodes), false), extra('typography')], count('typography')),
    fromChecks('colour', [e(() => m.palette(nodes)), e(() => m.textContrast(nodes, 45, 'Low text contrast'), false), extra('colour')], count('colour')),
    fromChecks('spacing', [e(() => m.spacingScale(nodes)), e(() => m.alignment(nodes, viewport)), e(() => m.overflow(nodes, doc), false), extra('spacing')], count('spacing')),
    fromChecks('hierarchy', [e(() => m.headings(nodes), false), e(() => m.ctaProminence(nodes, viewportH), false), extra('hierarchy')], count('hierarchy')),
    fromChecks('consistency', [e(() => m.buttonVariety(nodes)), e(() => m.linkVariety(nodes)), e(() => m.radiusVariety(nodes)), extra('consistency')], count('consistency')),
    fromChecks('accessibility', [e(() => m.altText(doc), false), e(() => m.textContrast(nodes, 35, 'Text fails WCAG AA'), false), e(() => m.tapTargets(nodes), false), e(() => m.unnamedControls(nodes, doc), false), extra('accessibility')], count('accessibility')),
    fromChecks('layout', [extra('layout')], count('layout')),
    fromChecks('sections', [extra('sections')], count('sections')),
    fromChecks('copy', [extra('copy')], count('copy')),
    safe(() => slopCategory(doc, extraCss, ctx), { id: 'slop', ...WEIGHTS.slop, score: 100, reason: 'not measured', findings: [] } as Category),
    fromChecks('craft', [craftCheck, extra('craft')], count('craft')),
    fromChecks('clutter', [clutterCheck, extra('clutter')], count('clutter'))
  ];

  const totalWeight = categories.reduce((s, c) => s + c.weight, 0);
  const before = Math.round(categories.reduce((s, c) => s + c.score * c.weight, 0) / totalWeight);
  const craftScore = categories.find((c) => c.id === 'craft')!.score;
  const clutterScore = categories.find((c) => c.id === 'clutter')!.score;
  const g = metrics ? gate(craftScore, clutterScore) : { factor: 1, reason: 'design floor not measured' };
  const slopScore = categories.find((c) => c.id === 'slop')!.score;
  const slopK = slopFactor(slopScore);
  const score = Math.round(before * g.factor * slopK);

  return { url: location.href, title: doc.title, viewport, score, letter: letterOf(score), categories, elements: nodes.length, metrics, gate: { ...g, before, slopFactor: slopK } };
}
