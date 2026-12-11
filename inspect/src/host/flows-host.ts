import { ToView, type ViewMessage } from '../messages';
import { loadFlows, loadNotes, saveFlow, saveNotes } from './flow-files';
import type { Flow, FlowImage, Note } from './flow-record';

export type FlowsHostDeps = { root: () => string; post: (message: ViewMessage) => void | Promise<unknown> };

export function flowsHost({ root, post }: FlowsHostDeps) {
  const show = async () => post({ kind: ToView.Flows, flows: await loadFlows(root()), notes: await loadNotes(root()) });

  return {
    show,
    async save(flow: Flow, images: FlowImage[]) {
      await saveFlow(root(), flow, images);
      await show();
    },
    async saveNotes(notes: Note[]) {
      await saveNotes(root(), notes);
    }
  };
}
