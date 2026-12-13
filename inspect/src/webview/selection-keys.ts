import { Move } from '../messages';

export enum Shortcut {
  Delete = 'delete',
  Duplicate = 'duplicate',
  Wrap = 'wrap',
  Unwrap = 'unwrap',
  Siblings = 'siblings',
  Copy = 'copy',
  Escape = 'escape',
  Parent = 'parent',
  Child = 'child',
  Next = 'next',
  Previous = 'previous'
}

type Binding = { shortcut: Shortcut; key: string; mod: boolean; shift?: boolean };

export const BINDINGS: Binding[] = [
  { shortcut: Shortcut.Delete, key: 'delete', mod: false },
  { shortcut: Shortcut.Delete, key: 'backspace', mod: false },
  { shortcut: Shortcut.Duplicate, key: 'd', mod: true },
  { shortcut: Shortcut.Wrap, key: 'g', mod: true, shift: false },
  { shortcut: Shortcut.Unwrap, key: 'g', mod: true, shift: true },
  { shortcut: Shortcut.Siblings, key: 'a', mod: true },
  { shortcut: Shortcut.Copy, key: 'c', mod: true },
  { shortcut: Shortcut.Escape, key: 'escape', mod: false },
  { shortcut: Shortcut.Child, key: 'enter', mod: false, shift: false },
  { shortcut: Shortcut.Parent, key: 'enter', mod: false, shift: true },
  { shortcut: Shortcut.Next, key: 'tab', mod: false, shift: false },
  { shortcut: Shortcut.Previous, key: 'tab', mod: false, shift: true }
];

export const MOVES: Partial<Record<Shortcut, Move>> = {
  [Shortcut.Parent]: Move.Parent,
  [Shortcut.Child]: Move.Child,
  [Shortcut.Next]: Move.Next,
  [Shortcut.Previous]: Move.Previous
};

type Press = { key: string; code?: string; shiftKey: boolean; metaKey: boolean; ctrlKey: boolean };

const LATIN_LETTER = /^[a-z]$/i;
const CYRILLIC = /\p{Script=Cyrillic}/u;
const LETTER_CODE = /^Key([A-Z])$/;

const PUNCTUATION_CODES: Record<string, string> = { BracketLeft: '[', BracketRight: ']', Backslash: '\\' };

export function letterOf(e: { key: string; code?: string }): string {
  if (LATIN_LETTER.test(e.key)) {
    return e.key.toLowerCase();
  }
  const punctuation = PUNCTUATION_CODES[e.code ?? ''];
  if (punctuation && CYRILLIC.test(e.key)) {
    return punctuation;
  }
  const physical = LETTER_CODE.exec(e.code ?? '');

  return physical ? physical[1].toLowerCase() : e.key.toLowerCase();
}

export function shortcutOf(e: Press, mac: boolean): Shortcut | null {
  const mod = mac ? e.metaKey : e.ctrlKey;
  const stray = mac ? e.ctrlKey : e.metaKey;
  const key = letterOf(e);
  if (stray) {
    return null;
  }

  return BINDINGS.find((b) => b.key === key && b.mod === mod && (b.shift === undefined || b.shift === e.shiftKey))?.shortcut ?? null;
}

export const isBadgesKey = (e: Press): boolean => letterOf(e) === 'i' && e.shiftKey && !e.metaKey && !e.ctrlKey;

export function isRedo(e: Press, mac: boolean): boolean {
  const mod = mac ? e.metaKey : e.ctrlKey;
  const key = letterOf(e);

  return mod && ((key === 'z' && e.shiftKey) || (key === 'y' && !mac && !e.shiftKey));
}

const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export const typingIn = (target: { tagName: string; isContentEditable?: boolean } | null): boolean => target !== null && (FIELDS.has(target.tagName) || Boolean(target.isContentEditable));

export const needsBareFocus = (shortcut: Shortcut): boolean => BINDINGS.some((b) => b.shortcut === shortcut && !b.mod);

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
