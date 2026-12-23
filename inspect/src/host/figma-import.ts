import type { Item } from '@feega/live-edit/design-system';
import { diffTokens } from '@feega/live-edit/token-import';
import { DiffAction, Kind, type DiffRow, type ImportRow, type ImportToken, type Skipped } from '@feega/live-edit/import-kinds';
import type { Links } from '@feega/figma-components/links';
import { Proposal } from '@feega/figma-components/match';
import { chosenOf, draftsOf, madeOf, editOffer, figmaSource, openDesign, readyOf, viewOf, type Download, type Draft, type DesignSource, type ImportedComponents, type Offer, type ProjectView } from './figma-components';
import { DesignTool } from './design-tool';
import { figmaMessage, type FigmaMessage } from './figma-paste/clipboard';
import { figFileMessage } from './figma-paste/fig-file';
import { PasteFailure, restOfPaste } from './figma-paste/figma-rest';
import { tokensOfPaste } from './figma-paste/paste-tokens';
import { FigmaStep, keyOf, type ComponentsView, type FigmaView, type PickEdit } from './figma-view';

export { FigmaStep, keyOf, type FigmaView };

export type FigmaStatus = { team: string; connected: boolean; connectedBy: string | null; canManage: boolean };

export type ImportedTokens = { tokens: ImportToken[]; outcome: string; note?: string };

export type FigmaApi = {
  status: () => Promise<FigmaStatus>;
  connect: () => Promise<{ redirectUrl: string }>;
  tokens: (file: string) => Promise<ImportedTokens>;
  components?: (file: string) => Promise<ImportedComponents>;
};

export type ComponentsDeps = { project: () => Promise<ProjectView | null>; stored: () => Promise<Links>; download: Download };

export type WriteResult = { ok: true; count: number; skipped: Skipped[]; created?: string | null } | { ok: false; reason: string };

enum Failure {
  NotConnected = 'not_connected',
  BadFile = 'bad_file_link',
  RateLimited = 'figma_rate_limited'
}

const UNAVAILABLE_TEXT = 'Figma could not be reached. Try again in a minute.';

const COMPONENTS_UNAVAILABLE_TEXT = 'Components could not be read from Figma. Try again in a minute.';

const UNSUPPORTED_TEXT = 'Figma components import into React and Svelte projects.';

const UNCONFIRMED_TEXT = 'Confirm the property mapping of each linked component first.';

const NOT_A_COPY_TEXT = 'That is not a Figma copy. In Figma, select your screens, copy, then paste here.';
const PASTE_FAILURE_TEXT: Record<PasteFailure, string> = {
  [PasteFailure.TooBig]: 'That copy is too large. Copy fewer screens at once.',
  [PasteFailure.Empty]: 'Nothing is drawn in that copy.'
};
const NOT_A_FILE_TEXT = 'That is not a Figma file. Save one from Figma with File, Save local copy.';
const PASTE_NOTE = 'From a copy: variables, images and library components are not in it.';

const SECONDS_PER_MINUTE = 60;

const TEXT_OF_FAILURE: Record<string, string> = {
  [Failure.BadFile]: 'That is not a Figma file link.',
  [Failure.RateLimited]: 'Figma is limiting file reads for this account. Try again later.'
};

function waitText(seconds: number): string {
  const minutes = Math.ceil(seconds / SECONDS_PER_MINUTE);

  return seconds < SECONDS_PER_MINUTE ? `${seconds} seconds` : `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

function textOf(error: Error & { retryAfter?: number }, otherwise: string): string {
  if (error.message === Failure.RateLimited && error.retryAfter) {
    return `Figma is limiting file reads. Try again in ${waitText(error.retryAfter)}.`;
  }

  return TEXT_OF_FAILURE[error.message] ?? otherwise;
}

const NO_IMAGES = { saved: 0, folder: '', failed: [] };

export type FigmaHostDeps = {
  api: FigmaApi | undefined;
  signedIn: () => Promise<boolean>;
  shown: (view: FigmaView) => unknown;
  openExternal: (url: string) => unknown;
  scan: () => Promise<Item[]>;
  write: (rows: ImportRow[], drafts: Draft[], fonts: string[], from: DesignTool) => Promise<WriteResult>;
  components?: () => ComponentsDeps | null;
};

export type ReviewDeps = Pick<FigmaHostDeps, 'scan' | 'write'>;

const SIGNED_OUT: FigmaView = { step: FigmaStep.SignedOut, team: null, connectedBy: null, canManage: false };

export function figmaHost({ api, signedIn, shown, openExternal, scan, write, components }: FigmaHostDeps) {
  let offered: DiffRow[] = [];
  let note: string | undefined;
  let offer: Offer | null = null;
  let unavailable: Pick<ComponentsView, 'unsupported' | 'error'> | null = null;
  let stamp = 0;
  let tool = DesignTool.Figma;
  let last: FigmaStatus | null = null;
  let entry = FigmaStep.SignedOut;

  const base = (): Pick<FigmaView, 'team' | 'connectedBy' | 'canManage'> => ({ team: last?.team ?? null, connectedBy: last?.connectedBy ?? null, canManage: last?.canManage ?? false });

  const componentsView = (): ComponentsView | undefined => (offer ? viewOf(offer) : unavailable ? { rows: [], targets: [], images: NO_IMAGES, ...unavailable } : undefined);

  const diffView = (error?: string): FigmaView => ({ ...base(), step: FigmaStep.Diff, stamp, rows: offered, components: componentsView(), note, error });

  async function status(): Promise<void> {
    if (!api || !(await signedIn())) {
      await shown(SIGNED_OUT);
      return;
    }
    try {
      last = await api.status();
      entry = last.connected ? FigmaStep.Connected : FigmaStep.Disconnected;
      await shown({ ...base(), step: entry });
    } catch {
      await shown({ ...SIGNED_OUT, step: FigmaStep.Disconnected, error: UNAVAILABLE_TEXT });
    }
  }

  async function connect(): Promise<void> {
    if (!api) {
      return;
    }
    try {
      openExternal((await api.connect()).redirectUrl);
    } catch {
      await shown({ ...base(), step: FigmaStep.Disconnected, error: UNAVAILABLE_TEXT });
    }
  }

  async function offerComponents(load: (() => Promise<DesignSource>) | null): Promise<void> {
    offer = null;
    unavailable = null;
    const deps = components?.();
    if (!load || !deps) {
      return;
    }
    const project = await deps.project();
    if (!project) {
      unavailable = { unsupported: UNSUPPORTED_TEXT };
      return;
    }
    try {
      offer = await openDesign(await load(), project, await deps.stored(), deps.download);
    } catch (error) {
      unavailable = { error: textOf(error as Error, COMPONENTS_UNAVAILABLE_TEXT) };
    }
  }

  async function present(from: DesignTool, tokens: ImportToken[], load: (() => Promise<DesignSource>) | null, found?: string): Promise<void> {
    tool = from;
    offered = diffTokens(tokens, await scan());
    note = found;
    await offerComponents(load);
    stamp++;
    await shown(diffView());
  }

  async function diff(file: string): Promise<void> {
    if (!api) {
      return;
    }
    try {
      const imported = await api.tokens(file);
      const parts = api.components;
      await present(DesignTool.Figma, imported.tokens, parts ? async () => figmaSource(await parts(file)) : null, imported.note);
    } catch (error) {
      const message = (error as Error).message;
      if (message === Failure.NotConnected) {
        await shown({ ...base(), step: FigmaStep.Disconnected });
        return;
      }
      await shown({ ...base(), step: FigmaStep.Connected, error: textOf(error as Error, UNAVAILABLE_TEXT) });
    }
  }

  async function paste(html: string): Promise<void> {
    await fromMessage(figmaMessage(html), NOT_A_COPY_TEXT);
  }

  async function file(base64: string): Promise<void> {
    await fromMessage(figFileMessage(Buffer.from(base64, 'base64')), NOT_A_FILE_TEXT);
  }

  async function fromMessage(message: FigmaMessage | null, unreadable: string): Promise<void> {
    const read = message ? restOfPaste(message) : null;
    if (!message || !read) {
      await shown({ ...base(), step: entry, error: unreadable });
      return;
    }
    if (!read.ok) {
      await shown({ ...base(), step: entry, error: PASTE_FAILURE_TEXT[read.failure] });
      return;
    }
    const imported: ImportedComponents = { file: read.file, variables: {}, images: {} };
    await present(DesignTool.Figma, tokensOfPaste(message), async () => figmaSource(imported), [PASTE_NOTE, ...read.notes].join(' '));
  }

  async function pick(id: string, edit: PickEdit): Promise<void> {
    if (!offer) {
      return;
    }
    editOffer(offer, id, edit);
    await shown(diffView());
  }

  async function apply(keys: string[]): Promise<void> {
    const chosen = new Set(keys);
    const rows = offered.filter((row) => row.action !== DiffAction.Skip && chosen.has(keyOf(row)));
    if (offer && !readyOf(offer)) {
      await shown(diffView(UNCONFIRMED_TEXT));
      return;
    }
    const drafts = offer ? draftsOf(offer) : [];
    if (!rows.length && !drafts.length) {
      return;
    }
    const fonts = [...rows.filter(({ kind }) => kind === Kind.Font).map(({ figma }) => figma), ...(offer?.source.fonts ?? [])];
    const out = await write(rows.map(({ name, figma, mode }) => ({ name, value: figma, mode })), drafts, fonts, tool);
    if (!out.ok) {
      await shown(diffView(out.reason));
      return;
    }
    await shown({ ...base(), step: FigmaStep.Applied, applied: { count: out.count, components: offer ? chosenOf(offer) : undefined, kinds: rows.map(({ kind }) => kind), skipped: out.skipped, created: out.created ?? null, arrived: offer ? viewOf(offer).rows.filter((row) => row.action !== Proposal.Skip) : [], ...(offer && madeOf(offer, drafts)) } });
  }

  return { status, connect, diff, paste, file, pick, apply, present };
}
