import { PreviewKind, attachmentNote, refreshWait, type PreviewSpec } from '../agents/preview';
import { ToHost } from '../messages';
import { toHost } from './host';
import { seeing } from './view-actions.svelte';

export type Attachment = { key: string; spec: PreviewSpec; path: string | null; drawing: boolean };

const ATTACH_PREFIX = 'attach:';

export const previews = $state<{ changedAt: number; fresh: Record<string, string>; attached: Attachment[]; refreshing: string | null; lastAt: number }>({ changedAt: 0, fresh: {}, attached: [], refreshing: null, lastAt: 0 });

let counter = 0;

export const markChanged = () => (previews.changedAt = Date.now());

export function addToChat(spec: PreviewSpec) {
  const key = `${ATTACH_PREFIX}${++counter}`;
  previews.attached = [...previews.attached, { key, spec, path: null, drawing: true }];
  toHost({ kind: ToHost.PreviewRefresh, from: key, spec });
}

export const dropAttachment = (key: string) => (previews.attached = previews.attached.filter((one) => one.key !== key));

export const takeAttachments = (): string[] => {
  const notes = previews.attached.map(({ spec, path }) => attachmentNote(spec, path));
  previews.attached = [];

  return notes;
};

export function previewFresh(from: string, path: string | null) {
  if (from.startsWith(ATTACH_PREFIX)) {
    previews.attached = previews.attached.map((one) => (one.key === from ? { ...one, path, drawing: false } : one));
    return;
  }
  previews.refreshing = null;
  path && (previews.fresh = { ...previews.fresh, [from]: path });
}

export function refreshStill(from: string, spec: PreviewSpec, now = Date.now()): number {
  const wait = refreshWait(previews.refreshing, previews.lastAt, now);
  if (wait > 0) {
    return wait;
  }
  previews.refreshing = from;
  previews.lastAt = now;
  toHost({ kind: ToHost.PreviewRefresh, from, spec });

  return 0;
}

export function currentPageSpec(): PreviewSpec {
  const now = seeing();
  const route = now?.page ?? '/';

  return now?.device ? { kind: PreviewKind.Page, target: route, extra: now.device } : { kind: PreviewKind.Canvas, target: route };
}
