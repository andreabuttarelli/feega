import { Proposal } from '@feega/figma-components/match';
import type { PropLink } from '@feega/figma-components/emit-shared';
import type { ComponentRow, ImageReport, LinkTarget, MapRow } from '../host/figma-view';

export const NO_PROP = '';

const LINK_PREFIX = 'link:';

export const variantsLabel = (count: number) => (count === 1 ? '1 variant' : `${count} variants`);

export const componentsTitle = (count: number) => `Components ${count}`;

export const applyComponentsLabel = (tokens: number, components: number): string => {
  const parts = [tokens ? (tokens === 1 ? '1 token' : `${tokens} tokens`) : '', components ? (components === 1 ? '1 component' : `${components} components`) : ''].filter(Boolean);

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
