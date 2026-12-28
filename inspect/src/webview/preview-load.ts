import { PAGE_LOADING } from '../../../packages/share-protocol/src/loading';
import { StartCause } from '../host/start-cause';
import { ServerState } from '../messages';

export enum Preview {
  Loading = 'loading',
  Ready = 'ready',
  NoBridge = 'no-bridge',
  PageNotLoaded = 'page-not-loaded'
}

export type PreviewFacts = { bridged: boolean; pageLoaded: boolean; graceOver: boolean; stalled: boolean };

export const BRIDGE_GRACE_MS = 4000;
export const PREVIEW_STALL_MS = 30000;

export function previewOf(facts: PreviewFacts): Preview {
  if (facts.bridged) {
    return Preview.Ready;
  }
  if (facts.pageLoaded && facts.graceOver) {
    return Preview.NoBridge;
  }
  return facts.stalled ? Preview.PageNotLoaded : Preview.Loading;
}

const HOST_BUSY = new Set([ServerState.Installing, ServerState.Starting, ServerState.Restarting]);

export const waitLimitRuns = ({ bridged, server }: { bridged: boolean; server: ServerState }): boolean => !bridged && !HOST_BUSY.has(server);

const EMPTY_TEXT: Record<Preview, string> = {
  [Preview.Loading]: 'Waiting for the page to load…',
  [Preview.PageNotLoaded]: 'The page did not load. Check that the dev server answers in your browser, then reload the preview.',
  [Preview.Ready]: 'Click anything in the page to edit it',
  [Preview.NoBridge]: 'The page has no Feega source map: element picking needs the feega-source-map plugin.'
};

const STALL_CAUSES: Partial<Record<Preview, StartCause>> = {
  [Preview.PageNotLoaded]: StartCause.PageNotLoaded,
  [Preview.NoBridge]: StartCause.NoBridge
};

export const stallCause = (preview: Preview): StartCause | null => STALL_CAUSES[preview] ?? null;

export const emptyText = (preview: Preview): string => EMPTY_TEXT[preview];

const LOADING_BY_SERVER: Partial<Record<ServerState, string>> = {
  [ServerState.Installing]: 'Adding what the page needs…'
};

const LOADING_DEFAULT = 'Loading the page…';

export const loadingTextOf = ({ phase, server }: { phase: string | null; server: ServerState }): string => phase ?? LOADING_BY_SERVER[server] ?? LOADING_DEFAULT;

export const loadedPage =(notice: unknown): boolean => notice !== PAGE_LOADING;

export const serverAfterLoad = (server: ServerState, preview: Preview): ServerState => (server === ServerState.Reloading && (preview === Preview.NoBridge || preview === Preview.PageNotLoaded) ? ServerState.Running : server);
