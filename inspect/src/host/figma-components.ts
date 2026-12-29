import type { ComponentRef, PropLink } from '@feega/figma-components/emit-shared';
import type { Styling } from '@feega/figma-components/emit-style';
import type { FigmaFile, VariableNames } from '@feega/figma-components/figma-file';
import { imageNodesOf, type ImageUrls } from '@feega/figma-components/images';
import { Framework, planDesign, type DesignRequest, type ImportPlan } from '@feega/figma-components/import-plan';
import { LINKS_FILE, serializeLinks, type Links } from '@feega/figma-components/links';
import { Proposal, matchComponents, suggestMapping, type Suggestion } from '@feega/figma-components/match';
import { previewScreen } from '@feega/figma-components/page-preview';
import { previewOf, type ComponentPreview } from '@feega/figma-components/preview';
import { readFigmaFile } from '@feega/figma-components/read';
import type { ProjectToken } from '@feega/figma-components/tokens';
import { planBoard, componentItems } from '@feega/figma-components/board-plan';
import type { Routing } from '@feega/figma-components/page-files';
import { ScreenMode, figmaScreens, routeSlug, type FrameSource, type ScreenSource } from '@feega/figma-components/page-plan';
import { slug } from '@feega/figma-components/safe';
import { DesignTool } from './design-tool';
import { PropKind, type DesignComponent, type DesignFile } from '@feega/figma-components/tree';
import { boardDrafts, type Shelf } from './figma-board';
import type { ExistingEntry } from './existing-components';
import { EditOp, type ComponentRow, type ComponentsView, type ImageReport, type LinkTarget, type MapRow, type PageMade, type BoardMade, type PickEdit, type ScreenRow, type ScreenShot } from './figma-view';

export enum RootPage {
  Free = 'free',
  Starter = 'starter',
  Yours = 'yours'
}

export type ProjectView = { tokens: ProjectToken[]; existing: ExistingEntry[]; framework: Framework; styling: Styling; directory: string; publicDir: string; pages?: { routing: Routing; routesDir: string; taken: string[]; boards: string[]; root: RootPage } };

export type ImportedComponents = { file: FigmaFile; variables: VariableNames; images: ImageUrls; imagesUnreadable?: boolean; imageReason?: (ref: string) => string };

export type ImageRef = { ref: string; layer: string };

export type DesignSource = { tool: DesignTool; images: ImageUrls; imageRefs: ImageRef[]; fonts: string[]; imagesUnreadable?: boolean; imageReason?: (ref: string) => string; folder?: string; read: (images: ImageUrls) => { design: DesignFile; screens: ScreenSource[] } };

type Layer = { style?: { fontFamily?: string }; children?: Layer[] };

function familiesIn(layer: Layer): string[] {
  return [...(layer.style?.fontFamily ? [layer.style.fontFamily] : []), ...(layer.children ?? []).flatMap(familiesIn)];
}

export const figmaSource = ({ file, variables, images, imagesUnreadable, imageReason }: ImportedComponents): DesignSource => ({
  tool: DesignTool.Figma,
  images,
  imageRefs: imageNodesOf(file),
  fonts: [...new Set(familiesIn(file.document))],
  imagesUnreadable,
  imageReason,
  read: (urls) => ({ design: readFigmaFile(file, variables, urls), screens: figmaScreens(file, variables, urls) })
});

export type Downloaded = { ok: true; bytes: Buffer; extension: string } | { ok: false; reason: string };

export type Download = (url: string) => Promise<Downloaded>;

export type Draft = { path: string; content: string; encoding?: 'base64' };

type Pick = { action: Proposal; target: string | null; mapping: PropLink[]; confirmed: boolean };

type Asset = { ref: string; path: string; url: string; base64: string; mime: string };

type Failure = { layer: string; reason: string };

export type Offer = {
  source: DesignSource;
  design: DesignFile;
  project: ProjectView;
  stored: Links;
  components: DesignComponent[];
  picks: Map<string, Pick>;
  previews: Map<string, ComponentPreview>;
  assets: Asset[];
  failed: Failure[];
  screens: ScreenSource[];
  modes: Map<string, ScreenMode>;
  routes: Map<string, string>;
  shots: Map<string, ScreenShot[]>;
  boardTitles: Map<string, string>;
  shelves: Map<string, Shelf>;
};

const ROUTE_ROOT = '/';

const IMAGE_FOLDER = 'figma';
const MIME_OF: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const NO_LINK = 'Figma gave no download link';
const NO_IMAGE_LIST = 'Figma did not list the images of this file';

const linkOf = ({ from, to, values }: Suggestion | PropLink): PropLink => ({ from, to, ...(values && { values }) });

const refOf = ({ name, path, named, mapping }: ExistingEntry): ComponentRef => ({ name, path, named, ...(mapping && { mapping }) });

async function fetchAssets(input: DesignSource, project: ProjectView, download: Download): Promise<{ assets: Asset[]; failed: Failure[] }> {
  const assets: Asset[] = [];
  const failed: Failure[] = [];
  const done = new Set<string>();
  const folder = input.folder ?? IMAGE_FOLDER;

  for (const { ref, layer } of input.imageRefs) {
    const url = input.images[ref];
    if (!url) {
      failed.push({ layer, reason: input.imageReason?.(ref) ?? (input.imagesUnreadable ? NO_IMAGE_LIST : NO_LINK) });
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
    assets.push({ ref, path: `${project.publicDir}/${folder}/${ref}.${got.extension}`, url: `/${folder}/${ref}.${got.extension}`, base64: got.bytes.toString('base64'), mime: MIME_OF[got.extension] ?? MIME_OF.png! });
  }

  return { assets, failed };
}

const urlsOf = (assets: Asset[]): ImageUrls => Object.fromEntries(assets.map((asset) => [asset.ref, asset.url]));

const embedded = (css: string, assets: Asset[]) => assets.reduce((text, asset) => text.replaceAll(`url("${asset.url}")`, `url("data:${asset.mime};base64,${asset.base64}")`).replaceAll(`src="${asset.url}"`, `src="data:${asset.mime};base64,${asset.base64}"`), css);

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

function shotsOf(screen: ScreenSource, project: ProjectView, components: DesignComponent[], assets: Asset[]): ScreenShot[] {
  return screen.frames.map((frame) => {
    const shown = previewScreen(frame.doc(), components, project.tokens);

    return { size: frame.widthClass, width: Math.round(frame.width), html: embedded(shown.html, assets), css: embedded(shown.css, assets) };
  });
}

const HOME_SLUGS = ['home', 'homepage', 'index'];

const firstRoute = (screen: ScreenSource, project: ProjectView): string => (HOME_SLUGS.includes(screen.slug) && project.pages?.root === RootPage.Starter ? ROUTE_ROOT : screen.slug);

const WHY_OF: Record<RootPage, string | null> = { [RootPage.Free]: null, [RootPage.Starter]: 'Replaces the framework starter page', [RootPage.Yours]: 'Your own page owns /' };

const whyOf = (screen: ScreenSource, want: string, project: ProjectView): string | null => {
  const root = project.pages?.root ?? RootPage.Free;
  const home = HOME_SLUGS.includes(screen.slug);

  return home && (want === '' ? root === RootPage.Starter : root === RootPage.Yours) ? WHY_OF[root] : null;
};

export const openOffer = (input: ImportedComponents, project: ProjectView, stored: Links, download: Download): Promise<Offer> => openDesign(figmaSource(input), project, stored, download);

export async function openDesign(source: DesignSource, project: ProjectView, stored: Links, download: Download): Promise<Offer> {
  const { assets, failed } = await fetchAssets(source, project, download);
  const { design, screens: read } = source.read(urlsOf(assets));
  const { components } = design;
  const picks = new Map(components.map((component) => [component.id, initialPick(component, project.existing, stored)]));
  const previews = new Map(components.map((component) => [component.id, previewOf(component, components, project.tokens)]));

  const screens = project.pages ? read : [];
  const modes = new Map(screens.map((screen) => [screen.id, ScreenMode.Page]));
  const routes = new Map(screens.map((screen) => [screen.id, firstRoute(screen, project)]));
  const shots = new Map(screens.map((screen) => [screen.id, shotsOf(screen, project, components, assets)]));

  return { source, design, project, stored, components, picks, previews, assets, failed, screens, modes, routes, shots, boardTitles: new Map(), shelves: new Map() };
}

const entryOf = (offer: Offer, file: string | null) => offer.project.existing.find((entry) => entry.file === file);

function requestOf(offer: Offer): DesignRequest {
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
  const picks = offer.screens.map((screen) => ({ id: screen.id, mode: offer.modes.get(screen.id)!, route: offer.routes.get(screen.id) }));
  const pages = project.pages && picks.some((pick) => pick.mode === ScreenMode.Page) ? { picks, routing: project.pages.routing, routesDir: project.pages.routesDir, taken: project.pages.taken } : undefined;

  return { design: offer.design, screens: offer.screens, tokens: project.tokens, existing: project.existing.map(refOf), links, framework: project.framework, styling: project.styling, directory: project.directory, decisions, mappings, pages };
}

export const planOf = (offer: Offer): ImportPlan => planDesign(requestOf(offer));

const targetOf = (offer: Offer): LinkTarget[] => offer.project.existing.map(({ file, name, props }) => ({ file, name, props: props?.map(({ key, options }) => ({ key, options: options ?? [] })) ?? null }));

function mapRows(component: DesignComponent, pick: Pick, target: ExistingEntry | undefined): MapRow[] {
  const asked = askedAbout(component, target, pick.mapping);

  return component.props
    .filter((prop) => prop.key !== 'state' && prop.kind !== PropKind.Swap)
    .map((prop) => ({ from: prop.key, label: prop.label, options: prop.kind === PropKind.Variant ? prop.options : [], link: pick.mapping.find((link) => link.from === prop.key) ?? { from: prop.key, to: null }, uncertain: asked.includes(prop.key) }));
}

const distinctFailures = (failures: Failure[]): Failure[] => [...new Map(failures.map((failure) => [`${failure.layer}|${failure.reason}`, failure])).values()];

export function viewOf(offer: Offer): ComponentsView {
  const planned = planOf(offer);
  const notes = planned.warnings;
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
  const images: ImageReport = { saved: offer.assets.length, folder: `${offer.project.publicDir}/${offer.source.folder ?? IMAGE_FOLDER}`, failed: distinctFailures(offer.failed) };

  const saved = new Map(planned.pages.map((page) => [page.screen, page.route]));
  const screens = offer.screens.map((screen): ScreenRow => {
    const want = routeSlug(offer.routes.get(screen.id)!);
    const route = saved.get(screen.name) ?? want;

    return { id: screen.id, name: screen.name, sizes: screen.frames.map((frame) => `${frame.widthClass} ${Math.round(frame.width)}`), mode: offer.modes.get(screen.id)!, route: `${ROUTE_ROOT}${want}`, saved: `${ROUTE_ROOT}${route}`, clash: route !== want || (offer.project.pages?.taken ?? []).includes(want), previews: offer.shots.get(screen.id)!, why: whyOf(screen, want, offer.project), warnings: [...new Set(notes.filter((note) => note.startsWith(`${screen.name}: `)).map((note) => note.slice(screen.name.length + 2)))] };
  });

  return { rows, screens: offer.screens.length ? screens : undefined, targets: targetOf(offer), images };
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
  if (edit.op === EditOp.Screen) {
    offer.modes.has(edit.id) && offer.modes.set(edit.id, edit.mode);

    return;
  }
  if (edit.op === EditOp.Route) {
    offer.routes.has(edit.id) && offer.routes.set(edit.id, edit.route);

    return;
  }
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

function boardsOf(offer: Offer, plan: ImportPlan): Draft[] {
  const { pages, framework, directory } = offer.project;
  const wanted = offer.screens.filter((screen) => offer.modes.get(screen.id) === ScreenMode.Board);
  if (!pages || wanted.length === 0) {
    return [];
  }
  const taken = [...pages.boards];
  const ext = framework === Framework.React ? 'tsx' : 'svelte';

  const titled = new Map<string, ScreenSource[]>();
  for (const screen of wanted) {
    const title = offer.boardTitles.get(screen.id) ?? screen.name;
    titled.set(title, [...(titled.get(title) ?? []), screen]);
  }

  return [...titled].flatMap(([title, together]) => {
    const board = planBoard({ sources: offer.screens, tokens: offer.project.tokens, framework, componentDir: directory, boardDir: `.feega/boards/${together[0]!.slug}`, resolve: (id) => plan.refs[id], screens: together.map(({ id }) => id) });
    const generated = new Set(plan.matches.filter((match) => match.action === Proposal.Add).map((match) => match.component.id));
    const items = componentItems(offer.components.filter((component) => generated.has(component.id)), (component) => plan.refs[component.id]?.name ?? null).map((item) => ({ ...item, file: `${directory}/${item.export}.${ext}`, export: framework === Framework.React ? item.export : '' }));
    const made = boardDrafts({ tool: offer.source.tool, onto: offer.shelves.get(title), title, taken, frames: board.frames, components: items });
    taken.push(made.board);

    return made.drafts;
  });
}

export function draftsOf(offer: Offer): Draft[] {
  const plan = planOf(offer);
  const links = { ...plan.links };
  const stored = serializeLinks(offer.stored);
  const next = serializeLinks(links);

  return [
    ...plan.files,
    ...boardsOf(offer, plan),
    ...offer.assets.map(({ path, base64 }): Draft => ({ path, content: base64, encoding: 'base64' })),
    ...(next === stored ? [] : [{ path: LINKS_FILE, content: next }])
  ];
}

const BOARD_FILE = /^\.feega\/boards\/([^/]+)\/board\.json$/;

export function madeOf(offer: Offer, drafts: Draft[]): { pages?: PageMade[]; boards?: BoardMade[] } {
  const rows = viewOf(offer).screens ?? [];
  const pages = rows.filter((row) => row.mode === ScreenMode.Page).map(({ name, saved, previews }) => ({ name, route: saved, previews }));
  const named = rows.filter((row) => row.mode === ScreenMode.Board);
  const boards = drafts.flatMap((draft) => {
    const id = BOARD_FILE.exec(draft.path)?.[1];
    if (!id) {
      return [];
    }
    const title = (JSON.parse(draft.content) as { title: string }).title;
    const together = named.filter((row) => (offer.boardTitles.get(row.id) ?? row.name) === title);

    return [{ id, name: title, previews: together.flatMap((row) => row.previews) }];
  });

  return { ...(pages.length && { pages }), ...(boards.length && { boards }) };
}
