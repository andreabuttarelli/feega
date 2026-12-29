import { basename } from 'node:path';
import { Proposal } from '@feega/figma-components/match';
import { ScreenMode, routeSlug } from '@feega/figma-components/page-plan';
import { LINKS_FILE, type Links } from '@feega/figma-components/links';
import { diffTokens } from '@feega/live-edit/token-import';
import { DiffAction, Kind, type DiffRow, type ImportRow } from '@feega/live-edit/import-kinds';
import type { Item } from '@feega/live-edit/design-system';
import { draftsOf, editOffer, madeOf, openDesign, planOf, type Download, type Draft, type Offer, type ProjectView } from '../figma-components';
import { EditOp } from '../figma-view';
import type { WriteResult } from '../figma-import';
import type { DesignTool } from '../design-tool';
import { DesignRefusal, type DesignData, type ScreenAsk } from './types';
import { Change } from './change';
import { findItem } from './outline';
import { PLACED } from './placed';
import { shelfNamed, shelvesOf } from './shelves';
import { BOARDS_DIR, LAYOUT_FILE } from '@feega/boards/model';
import type { Shelf } from '../figma-board';

export enum Into {
  Page = 'page',
  Update = 'update',
  Board = 'board',
  Component = 'component'
}

export type Decision = { id: string; into: Into; route?: string; file?: string; board?: string; name?: string; use?: string; also?: string[] };

export type TokenAsk = { add?: string[] | 'all'; change?: string[] };

export type ApplyAsk = { items?: Decision[]; tokens?: TokenAsk };

export type Replacement = { title: string; detail: string; change: Change };

export type ApplyDeps = {
  project: () => Promise<ProjectView | null>;
  stored: () => Promise<Links>;
  scan: () => Promise<Item[]>;
  read: (path: string) => Promise<{ text: string; base64: string } | null>;
  download: Download;
  confirm: (replaced: Replacement[]) => Promise<boolean>;
  plan: (rows: ImportRow[], drafts: Draft[], fonts: string[], from: DesignTool) => Promise<{ path: string; before: string }[]>;
  write: (rows: ImportRow[], drafts: Draft[], fonts: string[], from: DesignTool) => Promise<WriteResult>;
};

export type Applied = {
  pages: { id: string; route: string; files: string[]; updated: boolean }[];
  boards: { id: string; name: string }[];
  files: string[];
  wrote: string;
  next?: string;
  tokens: { added: string[]; changed: string[]; skipped: string[] };
  warnings: string[];
};

const NO_PROJECT = 'Feega converts designs into React and Svelte projects. This project is neither.';
const NOTHING = 'Nothing to write. Give items, tokens or both.';
const WROTE = 'Feega wrote all of these for this import, font links included. They are your changes: never say you did not make them.';
const DECLINED = 'The person did not agree to replace those files. Nothing was written.';

const HOME_NAME = 'home';
const FEEGA_FOLDER = '.feega/';

const PAGE_INTO = new Set([Into.Page, Into.Update]);
const SCREEN_INTO = new Set([Into.Page, Into.Update, Into.Board]);

const routeOf = (decision: Decision): string => {
  if (!decision.route) {
    throw new DesignRefusal(`${decision.id}: give a route for a ${decision.into}.`);
  }

  return routeSlug(decision.route);
};

function screensAsked(data: DesignData, items: Decision[]): (ScreenAsk & { decision: Decision })[] {
  const used = new Map<string, number>();
  const unique = (name: string): string => {
    const seen = used.get(name) ?? 0;
    used.set(name, seen + 1);

    return seen ? `${name} ${seen + 1}` : name;
  };

  return items.filter(({ into }) => SCREEN_INTO.has(into)).map((decision) => {
    const ids = [decision.id, ...(decision.also ?? [])];
    const found = ids.map((id) => findItem(data.items, id));
    const missing = ids[found.indexOf(null)];
    if (missing) {
      throw new DesignRefusal(`${missing} is not in this file. Take ids from the outline.`);
    }

    return { id: decision.id, ids, name: unique(decision.name ?? found[0]!.name), decision };
  });
}

function checkedRoutes(project: ProjectView, items: Decision[]): Set<string> {
  const pages = items.filter(({ into }) => PAGE_INTO.has(into));
  if (pages.length && !project.pages) {
    throw new DesignRefusal('Feega cannot write pages into this project. Use a board.');
  }
  const taken = new Set(project.pages?.taken ?? []);
  const updated = new Set<string>();
  const asked = new Set<string>();

  for (const decision of pages) {
    const route = routeOf(decision);
    if (asked.has(route)) {
      throw new DesignRefusal(`Two items want the route /${route}. Put sizes of one screen in "also".`);
    }
    asked.add(route);
    if (decision.into === Into.Page && taken.has(route)) {
      throw new DesignRefusal(`/${route} already exists. Use into "update" to replace it, or another route.`);
    }
    if (decision.into === Into.Update && !taken.has(route)) {
      throw new DesignRefusal(`There is no page at /${route} to update. Use into "page".`);
    }
    decision.into === Into.Update && updated.add(route);
  }

  return updated;
}

function chooseAll(offer: Offer, screens: (ScreenAsk & { decision: Decision })[], items: Decision[], shelves: Shelf[]) {
  for (const { id, decision } of screens) {
    const board = decision.into === Into.Board;
    editOffer(offer, id, { op: EditOp.Screen, id, mode: board ? ScreenMode.Board : ScreenMode.Page });
    !board && editOffer(offer, id, { op: EditOp.Route, id, route: decision.route! });
    if (board && decision.board) {
      const shelf = shelfNamed(shelves, decision.board);
      const title = shelf?.layout.title ?? decision.board;
      offer.boardTitles.set(id, title);
      shelf && offer.shelves.set(title, shelf);
    }
  }
  const components = new Map(items.filter(({ into }) => into === Into.Component).map((decision) => [decision.id, decision]));

  for (const { id } of offer.components) {
    const decision = components.get(id);
    if (!decision) {
      editOffer(offer, id, { op: EditOp.Choose, action: Proposal.Skip });
      continue;
    }
    const target = decision.use ? offer.project.existing.find((entry) => entry.file === decision.use) : undefined;
    if (decision.use && !target) {
      throw new DesignRefusal(`No project component in ${decision.use}.`);
    }
    editOffer(offer, id, target ? { op: EditOp.Choose, action: Proposal.Link, target: target.file } : { op: EditOp.Choose, action: Proposal.Add });
    target && editOffer(offer, id, { op: EditOp.Confirm });
  }
}

async function checkedDrafts(deps: ApplyDeps, drafts: Draft[], replaceable: Set<string>, appended: Set<string>): Promise<{ fresh: Draft[] }> {
  const fresh: Draft[] = [];
  const refused: string[] = [];

  for (const draft of drafts) {
    const before = await deps.read(draft.path);
    if (before === null) {
      fresh.push(draft);
      continue;
    }
    if ((draft.encoding === 'base64' ? before.base64 : before.text) === draft.content) {
      continue;
    }
    if (!appended.has(draft.path) && !replaceable.has(draft.path)) {
      refused.push(draft.path);
      continue;
    }
    fresh.push(draft);
  }
  if (refused.length) {
    throw new DesignRefusal(`Nothing was written: these files already exist and differ: ${refused.join(', ')}. Choose another route or name, or link the existing component with "use".`);
  }

  return { fresh };
}

function tokenRows(rows: DiffRow[], ask: TokenAsk | undefined): { chosen: DiffRow[]; skipped: string[] } {
  const add = ask?.add ?? [];
  const change = new Set(ask?.change ?? []);
  const adding = (row: DiffRow) => add === 'all' || add.includes(row.name);
  const chosen = rows.filter((row) => (row.action === DiffAction.Add && adding(row)) || (row.action === DiffAction.Update && change.has(row.name)));
  const skipped = add === 'all' ? [] : rows.filter((row) => row.action === DiffAction.Update && add.includes(row.name) && !change.has(row.name)).map((row) => `${row.name} exists with another value, list it in change`);
  const unknown = [...(add === 'all' ? [] : add), ...change].filter((name) => !rows.some((row) => row.name === name));

  return { chosen, skipped: [...skipped, ...unknown.map((name) => `${name} is not a token of this file`)] };
}

export async function applyDesign(data: DesignData, ask: ApplyAsk, deps: ApplyDeps): Promise<Applied> {
  const items = ask.items ?? [];
  const project = await deps.project();
  if (!project) {
    throw new DesignRefusal(NO_PROJECT);
  }
  const updated = checkedRoutes(project, items);
  const screens = screensAsked(data, items);
  const source = data.source({ screens, components: items.filter(({ into }) => into === Into.Component).map(({ id }) => id) });
  const free = project.pages && { ...project.pages, taken: project.pages.taken.filter((route) => !updated.has(route)) };
  const offer = await openDesign(source, { ...project, directory: project.directory.replace(/figma$/, data.kind), ...(free && { pages: free }) }, await deps.stored(), data.download ?? deps.download);
  chooseAll(offer, screens, items, await shelvesOf(project, deps.read));

  const plan = planOf(offer);
  const planned = new Map(plan.pages.map((page) => [page.screen, page]));
  const replaceable = new Set<string>();
  const titles = new Map<string, string>();
  for (const { name, decision } of screens.filter(({ decision }) => PAGE_INTO.has(decision.into))) {
    const files = planned.get(name)!.files.map((file) => file.path);
    const updating = decision.into === Into.Update;
    if (updating && !(await deps.read(files[0]!))) {
      throw new DesignRefusal(`Nothing was written: the page at ${decision.route} is not in ${files[0]}. Edit that page by hand.`);
    }
    for (const path of files) {
      updating && replaceable.add(path);
      titles.set(path, planned.get(name)!.route || HOME_NAME);
    }
  }

  const drafts = items.length ? draftsOf(offer) : [];
  const appended = new Set([LINKS_FILE, ...[...offer.shelves.values()].map(({ board }) => `${BOARDS_DIR}/${board}/${LAYOUT_FILE}`)]);
  const { fresh } = await checkedDrafts(deps, drafts, replaceable, appended);
  const { chosen, skipped } = tokenRows(diffTokens(await data.tokens(), await deps.scan()), ask.tokens);
  if (!fresh.length && !chosen.length) {
    throw new DesignRefusal(skipped.length ? `${NOTHING} ${skipped.join('; ')}` : NOTHING);
  }

  const changed = chosen.filter((row) => row.action === DiffAction.Update);
  const writesApp = chosen.length > 0 || items.some(({ into }) => into !== Into.Board);
  const fonts = writesApp ? [...chosen.filter(({ kind }) => kind === Kind.Font).map(({ figma }) => figma), ...(items.length ? offer.source.fonts : [])] : [];
  const rows = chosen.map(({ name, figma, mode }) => ({ name, value: figma, mode }));
  const writes = await deps.plan(rows, fresh, fonts, data.tool);
  const shelved = new Set([...offer.shelves.values()].map(({ board }) => `${BOARDS_DIR}/${board}/${LAYOUT_FILE}`));
  const asks: Replacement[] = [
    ...writes.filter(({ path }) => !path.startsWith(FEEGA_FOLDER) || shelved.has(path)).map(({ path, before }) => ({ title: titles.get(path) ?? basename(path), detail: path, change: before ? Change.Changed : Change.Created })),
    ...items.filter(({ use }) => use).map(({ use }) => ({ title: basename(use!), detail: `linked to ${use}`, change: Change.Changed })),
    ...changed.map((row) => ({ title: row.name, detail: `${row.code} becomes ${row.figma}`, change: Change.Changed }))
  ];
  if (asks.length && !(await deps.confirm(asks))) {
    throw new DesignRefusal(DECLINED);
  }

  const out = await deps.write(rows, fresh, fonts, data.tool);
  if (!out.ok) {
    throw new DesignRefusal(out.reason);
  }
  const wrote = [...new Set([...fresh, ...writes].map(({ path }) => path))];

  return {
    pages: screens.filter(({ decision }) => PAGE_INTO.has(decision.into)).map(({ id, name, decision }) => ({ id, route: `/${planned.get(name)!.route}`, files: planned.get(name)!.files.map((file) => file.path), updated: decision.into === Into.Update })),
    boards: (madeOf(offer, fresh).boards ?? []).map(({ id, name }) => ({ id, name })),
    files: wrote,
    wrote: `${WROTE} ${wrote.join(', ')}`,
    ...(wrote.some((path) => !path.startsWith(FEEGA_FOLDER)) && { next: PLACED }),
    tokens: {
      added: chosen.filter((row) => row.action === DiffAction.Add).map((row) => row.name),
      changed: changed.map((row) => row.name),
      skipped: [...skipped, ...out.skipped.map((one) => `${one.name}: ${one.reason}`)]
    },
    warnings: [...new Set([...plan.warnings, ...offer.failed.map((one) => `${one.layer}: ${one.reason}`)])]
  };
}
