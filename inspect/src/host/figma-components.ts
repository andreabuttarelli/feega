import type { ComponentRef, PropLink } from '@feega/figma-components/emit-shared';
import type { Styling } from '@feega/figma-components/emit-style';
import type { FigmaFile, VariableNames } from '@feega/figma-components/figma-file';
import { imageNodesOf, type ImageUrls } from '@feega/figma-components/images';
import { planImport, type Framework, type ImportPlan, type ImportRequest } from '@feega/figma-components/import-plan';
import { LINKS_FILE, serializeLinks, type Links } from '@feega/figma-components/links';
import { Proposal, matchComponents, suggestMapping, type Suggestion } from '@feega/figma-components/match';
import { previewOf, type ComponentPreview } from '@feega/figma-components/preview';
import { readFigmaFile } from '@feega/figma-components/read';
import type { ProjectToken } from '@feega/figma-components/tokens';
import { PropKind, type DesignComponent } from '@feega/figma-components/tree';
import type { ExistingEntry } from './existing-components';
import { EditOp, type ComponentRow, type ComponentsView, type ImageReport, type LinkTarget, type MapRow, type PickEdit } from './figma-view';

export type ProjectView = { tokens: ProjectToken[]; existing: ExistingEntry[]; framework: Framework; styling: Styling; directory: string; publicDir: string };

export type ImportedComponents = { file: FigmaFile; variables: VariableNames; images: ImageUrls; imagesUnreadable?: boolean };

export type Downloaded = { ok: true; bytes: Buffer; extension: string } | { ok: false; reason: string };

export type Download = (url: string) => Promise<Downloaded>;

export type Draft = { path: string; content: string; encoding?: 'base64' };

type Pick = { action: Proposal; target: string | null; mapping: PropLink[]; confirmed: boolean };

type Asset = { ref: string; path: string; url: string; base64: string; mime: string };

type Failure = { layer: string; reason: string };

export type Offer = {
  input: ImportedComponents;
  project: ProjectView;
  stored: Links;
  components: DesignComponent[];
  picks: Map<string, Pick>;
  previews: Map<string, ComponentPreview>;
  assets: Asset[];
  failed: Failure[];
};

const IMAGE_FOLDER = 'figma';
const MIME_OF: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const NO_LINK = 'Figma gave no download link';
const NO_IMAGE_LIST = 'Figma did not list the images of this file';

const linkOf = ({ from, to, values }: Suggestion | PropLink): PropLink => ({ from, to, ...(values && { values }) });

const refOf = ({ name, path, named, mapping }: ExistingEntry): ComponentRef => ({ name, path, named, ...(mapping && { mapping }) });

async function fetchAssets(input: ImportedComponents, project: ProjectView, download: Download): Promise<{ assets: Asset[]; failed: Failure[] }> {
  const assets: Asset[] = [];
  const failed: Failure[] = [];
  const done = new Set<string>();

  for (const { ref, layer } of imageNodesOf(input.file)) {
    const url = input.images[ref];
    if (!url) {
      failed.push({ layer, reason: input.imagesUnreadable ? NO_IMAGE_LIST : NO_LINK });
      continue;
    }
    if (done.has(ref)) {
      continue;
    }
    done.add(ref);
    const got = await download(url);
    if (!got.ok) {
      failed.push({ layer, reason: got.reason });
      continue;
    }
    assets.push({ ref, path: `${project.publicDir}/${IMAGE_FOLDER}/${ref}.${got.extension}`, url: `/${IMAGE_FOLDER}/${ref}.${got.extension}`, base64: got.bytes.toString('base64'), mime: MIME_OF[got.extension] ?? MIME_OF.png! });
  }

  return { assets, failed };
}

const urlsOf = (assets: Asset[]): ImageUrls => Object.fromEntries(assets.map((asset) => [asset.ref, asset.url]));

const embedded = (css: string, assets: Asset[]) => assets.reduce((text, asset) => text.replaceAll(`url("${asset.url}")`, `url("data:${asset.mime};base64,${asset.base64}")`), css);

const askedAbout = (component: DesignComponent, target: ExistingEntry | undefined, mapping: PropLink[]): string[] =>
  component.props.flatMap((prop) => {
    const link = mapping.find((entry) => entry.from === prop.key);
    const options = link?.to ? target?.props?.find((candidate) => candidate.key === link.to)?.options : undefined;
    const missing = prop.kind === PropKind.Variant && options?.length && prop.options.some((option) => !link?.values?.[option]);

    return missing ? [prop.key] : [];
  });

function initialPick(component: DesignComponent, existing: ExistingEntry[], stored: Links): Pick {
  const [match] = matchComponents([component], existing.map(({ file: _file, ...rest }) => rest), stored);
  const target = match?.action === Proposal.Link ? existing.find((entry) => entry.name === match.target!.name && entry.path === match.target!.path) : undefined;
  if (!match || !target) {
    return { action: Proposal.Add, target: null, mapping: [], confirmed: true };
  }
  const own = stored[component.id]?.mapping;
  const mapping = own ?? (match.suggestions ?? []).map(linkOf);

  return { action: Proposal.Link, target: target.file, mapping, confirmed: own !== undefined || askedAbout(component, target, mapping).length === 0 };
}

export async function openOffer(input: ImportedComponents, project: ProjectView, stored: Links, download: Download): Promise<Offer> {
  const { assets, failed } = await fetchAssets(input, project, download);
  const { components } = readFigmaFile(input.file, input.variables, urlsOf(assets));
  const picks = new Map(components.map((component) => [component.id, initialPick(component, project.existing, stored)]));
  const previews = new Map(components.map((component) => [component.id, previewOf(component, components, project.tokens)]));

  return { input, project, stored, components, picks, previews, assets, failed };
}

const entryOf = (offer: Offer, file: string | null) => offer.project.existing.find((entry) => entry.file === file);

function requestOf(offer: Offer): ImportRequest {
  const decisions: Record<string, Proposal> = {};
  const links: Links = { ...offer.stored };
  const mappings: Record<string, PropLink[]> = {};

  for (const [id, pick] of offer.picks) {
    decisions[id] = pick.action;
    const target = pick.action === Proposal.Link ? entryOf(offer, pick.target) : undefined;
    if (target) {
      links[id] = target;
      pick.confirmed && (mappings[id] = pick.mapping);
    }
  }
  const { project } = offer;

  return { file: offer.input.file, variables: offer.input.variables, images: urlsOf(offer.assets), tokens: project.tokens, existing: project.existing.map(refOf), links, framework: project.framework, styling: project.styling, directory: project.directory, decisions, mappings };
}

const planOf = (offer: Offer): ImportPlan => planImport(requestOf(offer));

const targetOf = (offer: Offer): LinkTarget[] => offer.project.existing.map(({ file, name, props }) => ({ file, name, props: props?.map(({ key, options }) => ({ key, options: options ?? [] })) ?? null }));

function mapRows(component: DesignComponent, pick: Pick, target: ExistingEntry | undefined): MapRow[] {
  const asked = askedAbout(component, target, pick.mapping);

  return component.props
    .filter((prop) => prop.key !== 'state' && prop.kind !== PropKind.Swap)
    .map((prop) => ({ from: prop.key, label: prop.label, options: prop.kind === PropKind.Variant ? prop.options : [], link: pick.mapping.find((link) => link.from === prop.key) ?? { from: prop.key, to: null }, uncertain: asked.includes(prop.key) }));
}

export function viewOf(offer: Offer): ComponentsView {
  const notes = planOf(offer).warnings;
  const rows = offer.components.map((component): ComponentRow => {
    const pick = offer.picks.get(component.id)!;
    const preview = offer.previews.get(component.id)!;
    const own = notes.filter((note) => note.startsWith(`${component.name}: `)).map((note) => note.slice(component.name.length + 2));

    return {
      id: component.id,
      name: component.name,
      variants: component.variants.length,
      css: embedded(preview.css, offer.assets),
      shown: preview.variants,
      states: preview.states,
      warnings: [...new Set([...component.warnings, ...own])],
      action: pick.action,
      target: pick.target,
      mapping: pick.action === Proposal.Link ? mapRows(component, pick, entryOf(offer, pick.target)) : [],
      confirmed: pick.confirmed
    };
  });
  const images: ImageReport = { saved: offer.assets.length, folder: `${offer.project.publicDir}/${IMAGE_FOLDER}`, failed: offer.failed };

  return { rows, targets: targetOf(offer), images };
}

function choose(offer: Offer, component: DesignComponent, pick: Pick, action: Proposal, asked: string | undefined) {
  pick.action = action;
  if (action !== Proposal.Link) {
    return;
  }
  const target = entryOf(offer, asked ?? pick.target) ?? offer.project.existing[0];
  if (!target || target.file === pick.target) {
    pick.target = target?.file ?? null;

    return;
  }
  const suggestions = suggestMapping(component, target);
  pick.target = target.file;
  pick.mapping = (suggestions ?? []).map(linkOf);
  pick.confirmed = askedAbout(component, target, pick.mapping).length === 0;
}

export function editOffer(offer: Offer, id: string, edit: PickEdit): void {
  const component = offer.components.find((candidate) => candidate.id === id);
  const pick = offer.picks.get(id);
  if (!component || !pick) {
    return;
  }
  if (edit.op === EditOp.Choose) {
    choose(offer, component, pick, edit.action, edit.target);
  }
  if (edit.op === EditOp.Map) {
    const at = pick.mapping.findIndex((link) => link.from === edit.link.from);
    pick.mapping = at < 0 ? [...pick.mapping, linkOf(edit.link)] : pick.mapping.map((link, index) => (index === at ? linkOf(edit.link) : link));
    pick.confirmed = askedAbout(component, entryOf(offer, pick.target), pick.mapping).length === 0;
  }
  if (edit.op === EditOp.Confirm) {
    pick.confirmed = true;
  }
}

const linking = (offer: Offer) => [...offer.picks.values()].filter((pick) => pick.action === Proposal.Link && entryOf(offer, pick.target));

export const readyOf = (offer: Offer) => linking(offer).every((pick) => pick.confirmed);

export const chosenOf = (offer: Offer) => [...offer.picks.values()].filter((pick) => pick.action !== Proposal.Skip).length;

export function draftsOf(offer: Offer): Draft[] {
  const plan = planOf(offer);
  const links = { ...plan.links };
  const stored = serializeLinks(offer.stored);
  const next = serializeLinks(links);

  return [
    ...plan.files,
    ...offer.assets.map(({ path, base64 }): Draft => ({ path, content: base64, encoding: 'base64' })),
    ...(next === stored ? [] : [{ path: LINKS_FILE, content: next }])
  ];
}
