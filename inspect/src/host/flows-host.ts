import { ToView, type ViewMessage } from '../messages';
import { loadFlows, loadLayout, loadNotes, loadSwarm, saveFlow, saveLayout, saveNotes } from './flow-files';
import { flowsCache, type CachedSnap } from './flows-cache';
import type { FlowLayout } from './flow-layout-file';
import type { Flow, FlowImage, Note } from './flow-record';
import { projectTestAccount } from './test-account';

export type FlowsHostDeps = { root: () => string; post: (message: ViewMessage) => void | Promise<unknown>; cacheDir?: string };

export function flowsHost({ root, post, cacheDir }: FlowsHostDeps) {
  const show = async () => post({ kind: ToView.Flows, flows: await loadFlows(root()), notes: await loadNotes(root()), layout: await loadLayout(root()), swarm: await loadSwarm(root()), account: await projectTestAccount(root()) });

  const cache = () => (cacheDir ? flowsCache({ dir: cacheDir, root: root() }) : null);

  return {
    show,
    async showCache() {
      await post({ kind: ToView.FlowsCache, entries: (await cache()?.load()) ?? [] });
    },
    async saveCache(entries: CachedSnap[]) {
      await cache()?.save(entries);
    },
    async save(flow: Flow, images: FlowImage[]) {
      await saveFlow(root(), flow, images);
      await show();
    },
    async saveNotes(notes: Note[]) {
      await saveNotes(root(), notes);
    },
    async saveLayout(layout: FlowLayout) {
      await saveLayout(root(), layout);
    }
  };
}
