import { PreviewState, ToHost } from '../../messages';
import { checkpoints } from '../checkpoints.svelte';
import { toHost } from '../host';
import { facts } from '../swipes/swipe-deck.svelte';
import { visual, type ShotPair } from '../visual-state.svelte';
import { previewOf, trees } from '../worktree-panel.svelte';
import { appPages } from './before-after.svelte';
import { live, missing, picture, waiting, type Side } from './side';
import { SourceKind } from './source';

export type Resolver = { name: (ref: string) => string; start?: (ref: string) => void; read: (ref: string) => Side; stop?: (ref: string) => void };

const PNG_PREFIX = 'data:image/png;base64,';
const NOW = 'now';
const NO_APP = 'The app is not running, so there is no page to show.';
const NO_VARIANT = 'This version is gone.';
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

function closeCheckpoint(ref: string) {
  const path = trees.peeked[ref]?.path;
  path && toHost({ kind: ToHost.TreeUnpeek, paths: [path] });
  trees.peeked = Object.fromEntries(Object.entries(trees.peeked).filter(([each]) => each !== ref));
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

export const RESOLVERS: Record<SourceKind, Resolver> = {
  [SourceKind.Page]: { name: () => NOW, read: () => (appPages.url ? live(appPages.url) : missing(NO_APP)) },
  [SourceKind.Variant]: { name: (ref) => rowOf(ref)?.name ?? 'variant', read: variantSide },
  [SourceKind.Proposal]: { name: () => 'proposal', read: (ref) => variantSide(proposalOf(ref)?.variant ?? '') },
  [SourceKind.Checkpoint]: { name: (ref) => checkpoints.list.find((one) => one.ref === ref)?.title ?? 'checkpoint', start: (ref) => toHost({ kind: ToHost.TreePeek, branch: ref }), read: checkpointSide, stop: closeCheckpoint },
  [SourceKind.Worktree]: { name: (ref) => trees.view?.trees.find((row) => row.path === ref)?.branch ?? 'worktree', start: (ref) => toHost({ kind: ToHost.TreeCompare, paths: [ref] }), read: previewSide },
  [SourceKind.ChangeBefore]: { name: () => 'before', start: askPicture, read: changeSide('before') },
  [SourceKind.ChangeAfter]: { name: () => NOW, start: askPicture, read: changeSide('after') }
};
