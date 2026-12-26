import type { Component } from 'svelte';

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

type Base = { id: string; label: string; icon?: RowIcon; mark?: RowMark };

export type Choice = { value: string; label: string; hint?: string; tag?: string };

export type MenuRow =
  | (Base & { kind: RowKind.Action; run: () => void })
  | (Base & { kind: RowKind.Toggle; on: boolean; set: (on: boolean) => void })
  | (Base & { kind: RowKind.Few; value: string; options: Choice[]; set: (value: string) => void })
  | (Base & { kind: RowKind.Many; value: string; options: Choice[]; set: (value: string) => void })
  | (Base & { kind: RowKind.Page; value?: string; search?: boolean; groups: MenuGroup[] })
  | (Base & { kind: RowKind.Pick; on: boolean; run: () => void })
  | (Base & { kind: RowKind.Head })
  | (Base & { kind: RowKind.Note; action?: { label: string; run: () => void } });

export type MenuGroup = MenuRow[];

export const languageName = (code: string): string => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
};
