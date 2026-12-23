import { Proposal } from '@feega/figma-components/match';
import type { PropLink } from '@feega/figma-components/emit-shared';
import { Kind, type DiffRow } from '@feega/live-edit/import-kinds';
import type { ComponentRow, ImageReport, LinkTarget, MapRow } from '../host/figma-view';

export const NO_PROP = '';

const LINK_PREFIX = 'link:';

export const variantsLabel = (count: number) => (count === 1 ? '1 variant' : `${count} variants`);

export const componentsTitle = (count: number) => `Components ${count}`;

export const USE_MINE = 'use';
export const ADD_NEW = 'add';

export const applyComponentsLabel = (tokens: number, components: number, screens = 0): string => {
  const parts = [tokens ? (tokens === 1 ? '1 token' : `${tokens} tokens`) : '', components ? (components === 1 ? '1 component' : `${components} components`) : '', screens ? (screens === 1 ? '1 screen' : `${screens} screens`) : ''].filter(Boolean);

  return parts.length ? `Apply ${parts.join(' and ')}` : 'Apply';
};

export const appliedComponentsLabel = (count: number) => (count === 1 ? 'Added 1 component. Undo it with the tokens from Changes.' : `Added ${count} components. Undo them with the tokens from Changes.`);

export type ChoiceOption = { value: string; label: string };

export const choicesOf = (targets: LinkTarget[]): ChoiceOption[] => [
  { value: Proposal.Add, label: 'Add' },
  ...targets.map((target) => ({ value: `${LINK_PREFIX}${target.file}`, label: `Link to ${target.name}` })),
  { value: Proposal.Skip, label: 'Skip' }
];

export const choiceOf = (row: ComponentRow): string => (row.action === Proposal.Link && row.target ? `${LINK_PREFIX}${row.target}` : row.action);

export type Choice = { action: Proposal; target?: string };

export const parseChoice = (value: string): Choice => (value.startsWith(LINK_PREFIX) ? { action: Proposal.Link, target: value.slice(LINK_PREFIX.length) } : { action: value as Proposal });

export const targetOf = (row: ComponentRow, targets: LinkTarget[]) => targets.find((target) => target.file === row.target);

export const valuesOf = (link: PropLink, from: MapRow): { figma: string; code: string }[] => from.options.map((figma) => ({ figma, code: link.values?.[figma] ?? '' }));

export const withTarget = (map: MapRow, to: string): PropLink => ({ from: map.from, to: to === NO_PROP ? null : to });

export const withValue = (map: MapRow, figma: string, code: string): PropLink => {
  const values = { ...map.link.values, [figma]: code };
  if (code === '') {
    delete values[figma];
  }

  return { from: map.from, to: map.link.to, ...(Object.keys(values).length && { values }) };
};

export const imagesLine = (report: ImageReport): string | null => {
  if (!report.saved && !report.failed.length) {
    return null;
  }
  const saved = report.saved ? `${report.saved === 1 ? '1 image' : `${report.saved} images`} saved to ${report.folder}` : '';
  const failed = report.failed.length ? `${report.failed.length === 1 ? '1 image' : `${report.failed.length} images`} could not be read` : '';

  return [saved, failed].filter(Boolean).join('. ');
};

const VARIANT_NOTE = /^variant "([^"]+)" (.+)$/;

const PLAIN_PHRASES: [RegExp, (combo: string, found: RegExpMatchArray) => string][] = [
  [/^repeats an earlier combination, dropped$/, (combo) => `${combo} repeated another variant and was left out`],
  [/^does not set (\w+), using (\w+)$/, (combo, found) => `${combo} does not set ${found[1]}, so ${found[2]} is used`],
  [/^names an axis "(\w+)" the set does not define$/, (combo, found) => `${combo} names "${found[1]}", which this component does not have`]
];

const isVariantNote = (warning: string) => VARIANT_NOTE.test(warning);

export const plainNote = (warning: string): string => {
  const found = VARIANT_NOTE.exec(warning);
  if (!found) {
    return warning;
  }
  const [, combo, rest] = found;
  for (const [pattern, say] of PLAIN_PHRASES) {
    const matched = pattern.exec(rest);
    if (matched) {
      return say(combo, matched);
    }
  }

  return warning;
};

export const quietLine = (row: ComponentRow): string | null => {
  const variants = row.warnings.filter(isVariantNote).length;
  const others = row.warnings.length - variants;
  const parts = [
    variants ? `${variants} of ${row.variants} variants were duplicates or incomplete` : '',
    others ? `${others === 1 ? '1 thing was' : `${others} things were`} simplified` : ''
  ].filter(Boolean);

  return parts.length ? parts.join('. ') : null;
};

export const matchLine = (name: string) => `You already have ${name}`;

export const unmatchedOptions = (map: MapRow): string[] => map.options.filter((option) => !map.link.values?.[option]);

export const stepOf = (variants: { label: string; html: string }[], option: string) => variants.find((variant) => variant.label.split(' / ').includes(option));

export const TOKENS_LABEL = 'Tokens';

const STRIP_KINDS: [Kind[], string, string][] = [
  [[Kind.Font, Kind.Size], 'font', 'fonts'],
  [[Kind.Radius], 'radius', 'radii'],
  [[Kind.Spacing], 'spacing', 'spacings'],
  [[Kind.Shadow], 'shadow', 'shadows']
];

export const stripLabel = (rows: DiffRow[]): string =>
  STRIP_KINDS.flatMap(([kinds, one, many]) => {
    const count = rows.filter((row) => kinds.includes(row.kind)).length;

    return count ? [`${count} ${count === 1 ? one : many}`] : [];
  }).join(', ');

export const SEARCH_AT = 12;
export const GROUP_AT = 8;
export const MORE_GROUP = 'More';

const GROUPS: [string, RegExp][] = [
  ['Buttons', /button|action|cta/i],
  ['Inputs', /input|select|checkbox|radio|toggle|switch|field|slider/i],
  ['Cards', /card|panel|tile/i],
  ['Navigation', /nav|menu|tabs?\b|header|footer|breadcrumb/i]
];

export const groupOfName = (name: string): string => GROUPS.find(([, pattern]) => pattern.test(name))?.[0] ?? MORE_GROUP;

export type Section = { title: string | null; rows: ComponentRow[] };

export function sectionsOf(rows: ComponentRow[], query: string): Section[] {
  const needle = query.trim().toLowerCase();
  const shown = needle ? rows.filter((row) => row.name.toLowerCase().includes(needle)) : rows;
  if (rows.length <= GROUP_AT) {
    return [{ title: null, rows: shown }];
  }
  const titles = [...GROUPS.map(([title]) => title), MORE_GROUP];

  return titles.map((title) => ({ title, rows: shown.filter((row) => groupOfName(row.name) === title) })).filter((section) => section.rows.length);
}

export const yoursLine = (file: string, props: { key: string; options?: string[] }[] | null): string => {
  const base = file.split('/').pop() ?? file;
  const detail = (props ?? []).map((prop) => (prop.options?.length ? `${prop.key}: ${prop.options.join(', ')}` : prop.key)).join(' · ');

  return detail ? `${base} · ${detail}` : base;
};

export const useMineLine = (name: string) => `We'll use your ${name}`;

export const figmaLine = (row: ComponentRow): string => row.mapping.map((map) => (map.options.length ? `${map.from}: ${map.options.join(', ')}` : map.from)).join(' · ');

export const questionsLabel = (count: number) => (count === 1 ? '1 question' : `${count} questions`);

export const questionsLeft = (count: number) => `${questionsLabel(count)} left`;
