import { FileKind, fileKindOf } from '../file-kind';
import { ToHost } from '../messages';
import { WhereField } from './editor-mode';
import { boardOf } from './boards-state.svelte';
import type { DiagramDeps } from './diagrams';
import { TargetKind, type Target } from './diagram-targets';
import { fileLookup, unaskedFiles } from './file-refs.svelte';
import { toHost } from './host';
import { viewFacts } from './view-facts.svelte';
import { openDocument } from './view-actions.svelte';
import { goBoard } from './work-tabs.svelte';

const openTarget = (target: Target) => {
  if (target.kind === TargetKind.Board) {
    goBoard(target.id, null);

    return;
  }
  if (fileKindOf(target.path) === FileKind.Markdown && openDocument(target.path)) {
    return;
  }
  toHost({ kind: ToHost.OpenFile, file: target.path, line: target.line });
};

export const diagramDeps = (open: DiagramDeps['open'] = openTarget): DiagramDeps => ({
  file: fileLookup,
  board: (id) => boardOf(id) !== null,
  askFiles: (paths) => {
    const fresh = unaskedFiles(paths);
    fresh.length && toHost({ kind: ToHost.FileRefs, paths: fresh });
  },
  open,
  failed: (error) => viewFacts.set(WhereField.Diagram, error === null ? null : `a diagram you wrote does not draw: ${error}`)
});
