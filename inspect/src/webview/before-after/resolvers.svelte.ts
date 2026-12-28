import { untrack } from 'svelte';
import { PreviewState, ToHost } from '../../messages';
import { frameUrlOf } from '../board-frame';
import { boards } from '../boards-state.svelte';
import { checkpoints } from '../checkpoints.svelte';
import { toHost } from '../host';
import { facts } from '../swipes/swipe-deck.svelte';
import { visual, type ShotPair } from '../visual-state.svelte';
import { previewOf, trees } from '../worktree-panel.svelte';
import { appPages } from './before-after.svelte';
import { live, liveFrame, missing, picture, waiting, type Side } from './side';
import { SourceKind } from './source';

export type Resolver = { name: (ref: string) => string; start?: (ref: string) => void; read: (ref: string) => Side; stop?: (ref: string) => void };

const PNG_PREFIX = 'data:image/png;base64,';
const NOW = 'now';
const NO_APP = 'The current page is not available. Start the app, or go back to the original if a variant is on.';
const NO_VARIANT = 'This version is gone.';
const NO_FRAME = 'This frame is gone, or the app is not running.';
const NO_PREVIEW = 'This version has no preview yet. Close another variant and try again.';
const NO_PICTURE = 'No picture was taken for this change.';

const rowOf = (id: string) => appPages.variants.find((row) => row.id === id);

function variantSide(id: string): Side {
  const row = rowOf(id);
  if (!row) {
    return missing(NO_VARIANT);
  }

  return row.url ? live(row.url) : missing(NO_PREVIEW);
}

function frameOf(ref: string) {
  const [board, item] = ref.split('/');

  return { board, item: boards.list.find((one) => one.id === board)?.items.find((one) => one.id === item) };
}

function frameSide(ref: string): Side {
  const { board, item } = frameOf(ref);
  const url = item ? frameUrlOf(appPages.url || null, board, item) : null;

  return url && item ? liveFrame(url, { width: item.w, height: item.h }) : missing(NO_FRAME);
}

function previewSide(path: string): Side {
  const preview = previewOf(path);
  if (preview?.state === PreviewState.Failed) {
    return missing(`This version could not start: ${preview.reason}`);
  }

  return preview?.state === PreviewState.Ready && preview.url ? live(preview.url) : waiting('Starting this version…');
}

function checkpointSide(ref: string): Side {
  const peeked = trees.peeked[ref];
  if (!peeked) {
    return waiting('Preparing this checkpoint…');
  }

  return peeked.path ? previewSide(peeked.path) : missing(`This checkpoint could not open: ${peeked.reason}`);
}

const leaving = new Map<string, () => void>();

function stayOpen(ref: string) {
  leaving.get(ref)?.();
  leaving.delete(ref);
}

function openCheckpoint(ref: string) {
  stayOpen(ref);
  toHost({ kind: ToHost.TreePeek, branch: ref });
}

function release(ref: string) {
  const path = trees.peeked[ref]?.path;
  path && toHost({ kind: ToHost.TreeUnpeek, paths: [path] });
  trees.peeked = Object.fromEntries(Object.entries(trees.peeked).filter(([each]) => each !== ref));
}

function releaseWhenReady(ref: string) {
  if (!leaving.has(ref)) {
    return;
  }

  const stopWaiting = $effect.root(() => {
    $effect(() => {
      if (!trees.peeked[ref]) {
        return;
      }
      untrack(() => release(ref));
      stayOpen(ref);
    });
  });
  leaving.set(ref, stopWaiting);
}

function closeCheckpoint(ref: string) {
  if (trees.peeked[ref]) {
    release(ref);
    return;
  }

  leaving.set(ref, () => undefined);
  queueMicrotask(() => releaseWhenReady(ref));
}

const askPicture = (ref: string) => visual.shots[Number(ref)] === undefined && toHost({ kind: ToHost.VisualGet, change: Number(ref) });

const changeSide = (moment: keyof ShotPair) => (ref: string): Side => {
  const pair = visual.shots[Number(ref)];
  if (pair === undefined) {
    return waiting('Loading the picture…');
  }
  const png = pair?.[moment];

  return png ? picture(`${PNG_PREFIX}${png}`) : missing(NO_PICTURE);
};

const proposalOf = (id: string) => facts.proposals.find((one) => one.id === id);

const branchOf = (path: string) => trees.view?.trees.find((row) => row.path === path)?.branch ?? Object.values(trees.peeked).find((one) => one.path === path)?.branch ?? 'worktree';

export const RESOLVERS: Record<SourceKind, Resolver> = {
  [SourceKind.Page]: { name: () => NOW, read: () => (appPages.url ? live(appPages.url) : missing(NO_APP)) },
  [SourceKind.Variant]: { name: (ref) => rowOf(ref)?.name ?? 'variant', read: variantSide },
  [SourceKind.Proposal]: { name: () => 'proposal', read: (ref) => variantSide(proposalOf(ref)?.variant ?? '') },
  [SourceKind.Checkpoint]: { name: (ref) => checkpoints.list.find((one) => one.ref === ref)?.title ?? 'checkpoint', start: openCheckpoint, read: checkpointSide, stop: closeCheckpoint },
  [SourceKind.Worktree]: { name: branchOf, start: (ref) => toHost({ kind: ToHost.TreeCompare, paths: [ref] }), read: previewSide },
  [SourceKind.Frame]: { name: (ref) => frameOf(ref).item?.name ?? 'frame', read: frameSide },
  [SourceKind.ChangeBefore]: { name: () => 'this change', start: askPicture, read: changeSide('before') },
  [SourceKind.ChangeAfter]: { name: () => NOW, start: askPicture, read: changeSide('after') }
};
