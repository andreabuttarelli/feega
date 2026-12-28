import { Origin, SeoKey, type Seo } from '@feega/site-text/seo/index';
import type { LayerNode } from './messages';

export enum Severity {
  Error = 'error',
  Warning = 'warning',
  Suggestion = 'suggestion'
}

export enum Fix {
  Seo = 'seo',
  None = 'none'
}

export enum Check {
  Title = 'title',
  Description = 'description',
  H1Missing = 'h1-missing',
  TitleLong = 'title-long',
  DescriptionLong = 'description-long',
  Image = 'image',
  H1Many = 'h1-many',
  Video = 'video',
  AgentsMd = 'agents-md',
  DesignMd = 'design-md',
  LessonsMd = 'lessons-md',
  ContextMd = 'context-md',
  LlmsTxt = 'llms-txt',
  Robots = 'robots',
  Sitemap = 'sitemap',
  StyleDrift = 'style-drift',
  TextDrift = 'text-drift',
  ScaleDrift = 'scale-drift',
  DetachedButtons = 'detached-buttons'
}

export type Facts = { seo: Seo | null; h1: number | null; paths: string[]; drift?: number; textDrift?: number; scaleDrift?: number; detached?: number };

export type Finding = { check: Check; severity: Severity; label: string; fix: Fix };

type Rule = { severity: Severity; label: string | ((facts: Facts) => string); fix: Fix; fails: (facts: Facts) => boolean };

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;
const WEB_DIRS = '(?:static|public)/';

const AGENT_FILES = /^(?:AGENTS|CLAUDE)\.md$/;
const DESIGN_FILE = /^DESIGN\.md$/;
const LESSONS_FILE = /^LESSONS\.md$/;
const CONTEXT_FILE = /^CONTEXT\.md$/;
const LLMS_FILE = new RegExp(`^${WEB_DIRS}llms\\.txt$`);
const ROBOTS_FILE = new RegExp(`^(?:${WEB_DIRS}robots\\.txt|(?:src/)?(?:app/robots\\.(?:ts|js)|routes/robots\\.txt/\\+server\\.(?:ts|js)))$`);
const SITEMAP_FILE = new RegExp(`^(?:${WEB_DIRS}sitemap[^/]*\\.xml|(?:src/)?(?:app/sitemap\\.(?:ts|js)|routes/sitemap\\.xml/\\+server\\.(?:ts|js)))$`);

const PROJECT_FILES = [AGENT_FILES, DESIGN_FILE, LESSONS_FILE, CONTEXT_FILE, LLMS_FILE, ROBOTS_FILE, SITEMAP_FILE];

const valueOf = (facts: Facts, key: SeoKey): string => {
  const found = facts.seo?.fields.find((field) => field.key === key);
  if (!found || found.origin === Origin.Absent) {
    return '';
  }

  return found.value;
};

const missing = (key: SeoKey) => (facts: Facts) => facts.seo !== null && !valueOf(facts, key);

const longer = (key: SeoKey, max: number) => (facts: Facts) => facts.seo !== null && valueOf(facts, key).length > max;

const absentFile = (pattern: RegExp) => (facts: Facts) => !facts.paths.some((path) => pattern.test(path));

const RULES: Record<Check, Rule> = {
  [Check.Title]: { severity: Severity.Error, label: 'Page has no title', fix: Fix.Seo, fails: missing(SeoKey.Title) },
  [Check.Description]: { severity: Severity.Error, label: 'Page has no meta description', fix: Fix.Seo, fails: missing(SeoKey.Description) },
  [Check.H1Missing]: { severity: Severity.Error, label: 'Page has no h1', fix: Fix.None, fails: (facts) => facts.h1 === 0 },
  [Check.TitleLong]: { severity: Severity.Warning, label: `Title longer than ${TITLE_MAX} characters`, fix: Fix.Seo, fails: longer(SeoKey.Title, TITLE_MAX) },
  [Check.DescriptionLong]: { severity: Severity.Warning, label: `Description longer than ${DESCRIPTION_MAX} characters`, fix: Fix.Seo, fails: longer(SeoKey.Description, DESCRIPTION_MAX) },
  [Check.Image]: { severity: Severity.Warning, label: 'No share image (og:image)', fix: Fix.Seo, fails: missing(SeoKey.Image) },
  [Check.H1Many]: { severity: Severity.Warning, label: 'More than one h1', fix: Fix.None, fails: (facts) => (facts.h1 ?? 0) > 1 },
  [Check.Video]: { severity: Severity.Suggestion, label: 'Add a share video (og:video)', fix: Fix.Seo, fails: missing(SeoKey.Video) },
  [Check.AgentsMd]: { severity: Severity.Suggestion, label: 'Add AGENTS.md: how agents should work here', fix: Fix.None, fails: absentFile(AGENT_FILES) },
  [Check.DesignMd]: { severity: Severity.Suggestion, label: 'Add DESIGN.md: the design rules', fix: Fix.None, fails: absentFile(DESIGN_FILE) },
  [Check.LessonsMd]: { severity: Severity.Suggestion, label: 'Add LESSONS.md: lessons from past incidents', fix: Fix.None, fails: absentFile(LESSONS_FILE) },
  [Check.ContextMd]: { severity: Severity.Suggestion, label: 'Add CONTEXT.md: the domain glossary', fix: Fix.None, fails: absentFile(CONTEXT_FILE) },
  [Check.LlmsTxt]: { severity: Severity.Suggestion, label: 'Add llms.txt for AI search', fix: Fix.None, fails: absentFile(LLMS_FILE) },
  [Check.Robots]: { severity: Severity.Suggestion, label: 'Add robots.txt', fix: Fix.None, fails: absentFile(ROBOTS_FILE) },
  [Check.Sitemap]: { severity: Severity.Suggestion, label: 'Add a sitemap', fix: Fix.None, fails: absentFile(SITEMAP_FILE) },
  [Check.StyleDrift]: { severity: Severity.Warning, label: (facts) => `Style drift: ${facts.drift} unlinked ${facts.drift === 1 ? 'colour' : 'colours'}`, fix: Fix.None, fails: (facts) => (facts.drift ?? 0) > 0 },
  [Check.TextDrift]: { severity: Severity.Warning, label: (facts) => `Style drift: ${facts.textDrift} text ${facts.textDrift === 1 ? 'style' : 'styles'} written by hand`, fix: Fix.None, fails: (facts) => (facts.textDrift ?? 0) > 0 },
  [Check.ScaleDrift]: { severity: Severity.Warning, label: (facts) => `Style drift: ${facts.scaleDrift} ${facts.scaleDrift === 1 ? 'value' : 'values'} off the spacing, radius, height or shadow scale`, fix: Fix.None, fails: (facts) => (facts.scaleDrift ?? 0) > 0 },
  [Check.DetachedButtons]: { severity: Severity.Warning, label: (facts) => `${facts.detached} ${facts.detached === 1 ? 'button does' : 'buttons do'} not use the shared Button`, fix: Fix.None, fails: (facts) => (facts.detached ?? 0) > 0 }
};

const H1 = 'h1';

const SEVERITY_ORDER = Object.values(Severity);

export const auditedPaths = (paths: string[]): string[] => paths.filter((path) => PROJECT_FILES.some((pattern) => pattern.test(path)));

export function findingsOf(facts: Facts): Finding[] {
  const found = (Object.entries(RULES) as [Check, Rule][]).filter(([, rule]) => rule.fails(facts));
  const findings = found.map(([check, { severity, label, fix }]) => ({ check, severity, label: typeof label === 'function' ? label(facts) : label, fix }));

  return findings.sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
}

export const worstSeverity = (findings: Finding[]): Severity | null => SEVERITY_ORDER.find((severity) => findings.some((finding) => finding.severity === severity)) ?? null;

const h1In = (nodes: LayerNode[]): number => nodes.reduce((sum, node) => sum + (node.tag === H1 ? 1 : 0) + h1In(node.children), 0);

export const h1Of = (tree: LayerNode[]): number | null => (tree.length ? h1In(tree) : null);
