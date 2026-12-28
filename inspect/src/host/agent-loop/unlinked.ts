import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { scanButtons } from '@feega/live-edit/detached-buttons';
import { planLink, scanUnlinked, type Drift, type Occurrence } from '@feega/live-edit/unlinked-colours';
import { scanUnlinkedScales } from '@feega/live-edit/unlinked-scales';
import { scanUnlinkedText } from '@feega/live-edit/unlinked-text';
import { driftExceptions, ExceptionOp, writeExceptions } from '../design-config';
import type { Exception } from '@feega/live-edit/unlinked-colours';
import { sourcesOf } from './design-brief';

export enum LinkAction {
  Link = 'link',
  Except = 'except'
}

export enum DriftKind {
  Colour = 'colour',
  Text = 'text',
  Scale = 'scale'
}

export type Report = { total: number; excepted: number; styles: { token: string; value: string; count: number; occurrences: { file: string; line: number; literal: string; replacement: string }[] }[] };

export type LinkAsk = { kind?: DriftKind; token?: string; file?: string; line?: number; action: LinkAction };

export type Linked = { ok: true; changed: number } | { ok: false; reason: string };

export const NOTHING_MATCHES = 'no unlinked colour matches';

const SCANS: Record<DriftKind, (files: { path: string; text: string }[], exceptions: Exception[]) => Drift> = {
  [DriftKind.Colour]: scanUnlinked,
  [DriftKind.Text]: scanUnlinkedText,
  [DriftKind.Scale]: scanUnlinkedScales
};

async function driftOf(root: string, kind: DriftKind) {
  return SCANS[kind](await sourcesOf(root), await driftExceptions(root));
}

export async function detachedButtons(root: string) {
  const { reference, detached, excepted } = scanButtons(await sourcesOf(root), await driftExceptions(root));

  return { reference, excepted, total: detached.length, detached: detached.map(({ context: _context, ...rest }) => rest) };
}

export async function unlinkedColours(root: string, kind = DriftKind.Colour): Promise<Report> {
  const { styles, excepted } = await driftOf(root, kind);

  return {
    total: styles.reduce((sum, style) => sum + style.occurrences.length, 0),
    excepted,
    styles: styles.map(({ token, value, occurrences }) => ({ token, value, count: occurrences.length, occurrences: occurrences.map(({ file, line, literal, replacement }) => ({ file, line, literal, replacement })) }))
  };
}

const matches = (o: Occurrence, ask: LinkAsk) => (ask.token === undefined || o.token === ask.token) && (ask.file === undefined || o.file === ask.file) && (ask.line === undefined || o.line === ask.line);

export const matching = (occurrences: Occurrence[], ask: LinkAsk): Occurrence[] => occurrences.filter((o) => matches(o, ask));

const ACTIONS: Record<LinkAction, (root: string, found: Occurrence[]) => Promise<Linked>> = {
  [LinkAction.Link]: async (root, found) => {
    const read = async (path: string) => (await sourcesOf(root)).find((f) => f.path === path)?.text ?? null;
    const planned = await planLink(read, found);
    if (!planned.ok) {
      return planned;
    }
    for (const change of planned.changes) {
      await mkdir(dirname(join(root, change.path)), { recursive: true });
      await writeFile(join(root, change.path), change.after);
    }

    return { ok: true, changed: found.length };
  },
  [LinkAction.Except]: async (root, found) => {
    await writeExceptions(root, ExceptionOp.Add, found.map(({ file, context, literal }) => ({ file, context, literal })));

    return { ok: true, changed: found.length };
  }
};

export async function linkColours(root: string, ask: LinkAsk): Promise<Linked> {
  const { styles } = await driftOf(root, ask.kind ?? DriftKind.Colour);
  const found = matching(styles.flatMap((style) => style.occurrences), ask);

  return found.length ? ACTIONS[ask.action](root, found) : { ok: false, reason: NOTHING_MATCHES };
}
