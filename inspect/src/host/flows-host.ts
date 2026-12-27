import { ToView, type ViewMessage } from '../messages';
import { loadFlows, loadLayout, loadSwarm, saveFlow, saveLayout } from './flow-files';
import { runnerOf } from './git-runner';
import { boardViewsCache, type ViewEntry } from './board-views-cache';
import { flowsCache, rendererOf, type CachedSnap } from './flows-cache';
import type { FlowLayout } from './flow-layout-file';
import { saveForAgent } from './flow-agent';
import { PictureStore, type Flow, type FlowImage, type LoadedFlow, type ReplayReport, type Step } from './flow-record';
import { projectTestAccount } from './test-account';
import { watchFeega } from './feega-watch';
import { flowPictureCache } from './flow-picture-cache';

const FLOWS_PREFIX = '.feega/flows/';
const SWARM_NAME = '.feega/swarm.json';
const VIEW_OWNED = ['.feega/flows/notes.json', '.feega/flows/layout.json'];

const ATOMIC_TEMP = /\.tmp$/;

const fromOutside = (name: string) => !ATOMIC_TEMP.test(name) && (name === SWARM_NAME || (name.startsWith(FLOWS_PREFIX) && !VIEW_OWNED.includes(name)));

export type FlowsHostDeps = { root: () => string; post: (message: ViewMessage) => void | Promise<unknown>; replay: (slug: string) => Promise<ReplayReport>; cacheDir?: string; bridgeDir?: () => string };

export function flowsHost({ root, post, replay, cacheDir, bridgeDir }: FlowsHostDeps) {
  const pictures = () => (cacheDir ? flowPictureCache({ dir: cacheDir, root: root() }) : null);
  let lastShown = '';

  const boxed = async (step: Step): Promise<Step> => {
    const box = await pictures()?.box(step.image);
    if (box === undefined) {
      return step;
    }

    return box ? { ...step, box } : { ...step, box, lost: true };
  };

  const compose = async () => {
    const cached = new Set<string>();
    const fromCache = async (path: string) => {
      const data = (await pictures()?.read(path)) ?? null;
      data && cached.add(path);

      return data;
    };
    const loaded = await loadFlows(root(), fromCache);
    const relocate = async ({ flow, images }: LoadedFlow): Promise<LoadedFlow> => ({ flow: { ...flow, steps: await Promise.all(flow.steps.map(async (step) => (cached.has(step.image) ? boxed(step) : step))) }, images });
    const message = { kind: ToView.Flows as const, flows: await Promise.all(loaded.map(relocate)), layout: await loadLayout(root()), swarm: await loadSwarm(root()), account: await projectTestAccount(root()) };

    return { message, text: JSON.stringify(message) };
  };

  const read = async () => {
    const { message, text } = await compose();
    lastShown = text;
    await post(message);
  };

  const readChanged = async () => {
    const { message, text } = await compose();
    if (text === lastShown) {
      return;
    }
    lastShown = text;
    await post(message);
  };

  let queue: Promise<unknown> = Promise.resolve();
  const show = () => (queue = queue.then(read, read));
  const showChanged = () => (queue = queue.then(readChanged, readChanged));

  const git = runnerOf('git');
  const headOf = () => git.text(root(), ['rev-parse', 'HEAD']).catch(() => '');

  const cache = async () => (cacheDir ? flowsCache({ dir: cacheDir, root: root(), renderer: bridgeDir ? await rendererOf(bridgeDir()) : '', head: await headOf() }) : null);

  return {
    show,
    showChanged,
    async showCache() {
      const first = await (await cache())?.loadFirst();
      await post({ kind: ToView.FlowsCache, entries: first?.entries ?? [] });
      const keys = (await first?.stale()) ?? [];
      keys.length > 0 && (await post({ kind: ToView.FlowsCacheStale, keys }));
    },
    async showViews(board: string) {
      await post({ kind: ToView.BoardViews, board, entries: cacheDir ? await boardViewsCache({ dir: cacheDir, root: root() }).load(board) : [] });
    },
    async saveView(entry: ViewEntry) {
      cacheDir && (await boardViewsCache({ dir: cacheDir, root: root() }).save(entry));
    },
    async saveCache(entries: CachedSnap[]) {
      await (await cache())?.save(entries);
    },
    async save(flow: Flow, images: FlowImage[], store = PictureStore.Repo) {
      if (store === PictureStore.Cache) {
        await pictures()?.save(images);
        await pictures()?.saveBoxes(flow.steps);
      } else {
        await saveFlow(root(), flow, images);
      }
      await showChanged();
    },
    saveForAgent: (raw: unknown) => saveForAgent({ root, replay, show }, raw),
    async saveLayout(layout: FlowLayout) {
      await saveLayout(root(), layout);
    },
    watch() {
      return watchFeega(fromOutside)(root(), () => void showChanged());
    }
  };
}
