import type { Component } from 'svelte';
import type { FeegoLook } from '../../../packages/faces/src';

export enum RowKind {
  Action = 'action',
  Toggle = 'toggle',
  Few = 'few',
  Many = 'many',
  Page = 'page',
  Pick = 'pick',
  Head = 'head',
  Note = 'note'
}

export type RowIcon = Component<{ size?: number }>;

export type RowMark = { logo: { viewBox: string; path: string } | null; initial: string };

type Base = { id: string; label: string; icon?: RowIcon; mark?: RowMark; face?: FeegoLook };

export type Choice = { value: string; label: string; hint?: string; tag?: string };

export type MenuRow =
  | (Base & { kind: RowKind.Action; more?: boolean; run: () => void })
  | (Base & { kind: RowKind.Toggle; on: boolean; set: (on: boolean) => void })
  | (Base & { kind: RowKind.Few; value: string; options: Choice[]; set: (value: string) => void })
  | (Base & { kind: RowKind.Many; value: string; options: Choice[]; set: (value: string) => void })
  | (Base & { kind: RowKind.Page; value?: string; search?: boolean; groups: MenuGroup[] })
  | (Base & { kind: RowKind.Pick; on: boolean; tag?: string; run: () => void })
  | (Base & { kind: RowKind.Head })
  | (Base & { kind: RowKind.Note; action?: { label: string; run: () => void } });

export type MenuGroup = MenuRow[];

export const PAGE_SIZE = 30;
export const SEARCH_CAP = 50;

export type PagedGroups = { groups: MenuGroup[]; remaining: number; matched: number };

const matchesQuery = (row: MenuRow, needle: string): boolean => row.label.toLowerCase().includes(needle) || row.id.toLowerCase().includes(needle);

export function pageGroups(groups: MenuGroup[], query: string, limit: number): PagedGroups {
  const needle = query.trim().toLowerCase();
  const cap = needle ? Math.max(limit, SEARCH_CAP) : limit;
  let kept = 0;
  let matched = 0;
  const out: MenuGroup[] = [];

  for (const group of groups) {
    const rows: MenuRow[] = [];
    for (const row of group) {
      if (row.kind !== RowKind.Pick) {
        if (!needle || row.kind !== RowKind.Head) {
          rows.push(row);
        }
        continue;
      }
      if (needle && !matchesQuery(row, needle)) {
        continue;
      }
      matched++;
      if (kept < cap) {
        kept++;
        rows.push(row);
      }
    }
    if (rows.length) {
      out.push(rows);
    }
  }

  return { groups: out, remaining: Math.max(0, matched - kept), matched };
}

export const languageName = (code: string): string => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
};
