import { ItemKind } from '../../../packages/boards/src/model';
import { linkContent } from '../../../packages/boards/src/kinds';

export enum KeyAction {
  Delete = 'delete',
  Duplicate = 'duplicate',
  Undo = 'undo',
  Redo = 'redo',
  All = 'all',
  Clear = 'clear',
  Front = 'front',
  Back = 'back'
}

export const WHOLE_ITEM_ONLY = new Set([KeyAction.Delete, KeyAction.Duplicate, KeyAction.Front, KeyAction.Back, KeyAction.Undo, KeyAction.Redo]);

export enum KeyFrom {
  Canvas = 'canvas',
  Tree = 'tree'
}

type Context = { from: KeyFrom; inside: boolean };

export const canvasTakes = (action: KeyAction, { from, inside }: Context): boolean => {
  if (action === KeyAction.Delete && from === KeyFrom.Tree) {
    return false;
  }

  return !(inside && WHOLE_ITEM_ONLY.has(action));
};

type Press = { key: string; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean };

const WITH_COMMAND: Record<string, (shift: boolean) => KeyAction> = {
  z: (shift) => (shift ? KeyAction.Redo : KeyAction.Undo),
  y: () => KeyAction.Redo,
  d: () => KeyAction.Duplicate,
  a: () => KeyAction.All,
  ']': () => KeyAction.Front,
  '[': () => KeyAction.Back
};

const PLAIN: Record<string, KeyAction> = { Delete: KeyAction.Delete, Backspace: KeyAction.Delete, Escape: KeyAction.Clear };

export function keyActionOf(e: Press): KeyAction | null {
  if (e.metaKey || e.ctrlKey) {
    return WITH_COMMAND[e.key.toLowerCase()]?.(e.shiftKey) ?? null;
  }

  return PLAIN[e.key] ?? null;
}

const URL_ONLY = /^https?:\/\/\S+$/i;
const LONG_TEXT_CHARS = 400;
const MARKDOWN_HINT = /^(#{1,6}\s|[-*]\s|\d+\.\s|```)/m;

export function pastedItem(text: string): { kind: ItemKind; content: string } | null {
  const body = text.trim();
  if (!body) {
    return null;
  }
  if (URL_ONLY.test(body)) {
    return { kind: ItemKind.Link, content: linkContent(body) };
  }

  return body.length > LONG_TEXT_CHARS || MARKDOWN_HINT.test(body) ? { kind: ItemKind.Doc, content: body } : { kind: ItemKind.Text, content: body };
}
