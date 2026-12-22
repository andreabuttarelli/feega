import { createHash } from 'node:crypto';
import { notesOf } from './memory-text';

export const NOTE_MAX_CHARS = 300;

const KEY_CHARS = 12;
const BULLET = /^[-*] /;
const BULLET_MARK = /^(?:[-*](?:\s+|$))+/;

export enum OpKind {
  Remember = 'remember',
  Update = 'update',
  Forget = 'forget',
  Edit = 'edit'
}

export type Op = { kind: OpKind.Remember; text: string } | { kind: OpKind.Update; match: string; text: string } | { kind: OpKind.Forget; match: string };

export type Applied = { ok: true; file: string; wrote: string | null; removed: string | null } | { ok: false; error: string };

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

const cleaned = (text: string): string => oneLine(oneLine(text).replace(BULLET_MARK, ''));

const textOf = (block: string): string => cleaned(block.replace(BULLET, ''));

export const noteKey = (text: string): string => createHash('sha1').update(oneLine(text)).digest('hex').slice(0, KEY_CHARS);

const failed = (error: string): Applied => ({ ok: false, error });

const rebuilt = (blocks: string[]): string => (blocks.length ? `${blocks.join('\n')}\n` : '');

const blocksOf = (file: string): string[] => (file.trim() ? notesOf(file.replace(/\n+$/, '')) : []);

function remember(blocks: string[], text: string): Applied {
  const note = cleaned(text);
  if (!note) {
    return failed('A note needs some text.');
  }
  if (note.length > NOTE_MAX_CHARS) {
    return failed(`A note is at most ${NOTE_MAX_CHARS} characters. Write it shorter.`);
  }
  if (blocks.some((block) => BULLET.test(block) && textOf(block) === note)) {
    return { ok: true, file: rebuilt(blocks), wrote: null, removed: null };
  }

  return { ok: true, file: rebuilt([...blocks, `- ${note}`]), wrote: note, removed: null };
}

function change(blocks: string[], match: string, text: string | null, owned: ReadonlySet<string>): Applied {
  const wanted = oneLine(match).toLowerCase();
  if (!wanted) {
    return failed('Say which note: match needs some of its words.');
  }
  const found = blocks.flatMap((block, at) => (BULLET.test(block) && textOf(block).toLowerCase().includes(wanted) ? [at] : []));
  if (found.length === 0) {
    return failed(`No note matches "${match}".`);
  }
  if (found.length > 1) {
    return failed(`${found.length} notes match "${match}". Use more of its words.`);
  }

  const old = textOf(blocks[found[0]]);
  if (!owned.has(noteKey(old))) {
    return failed('The user wrote or edited that note. Leave it as it is, and tell the user if it should change.');
  }
  if (text === null) {
    return { ok: true, file: rebuilt(blocks.filter((_, at) => at !== found[0])), wrote: null, removed: old };
  }

  const next = cleaned(text);
  if (!next || next.length > NOTE_MAX_CHARS) {
    return failed(`A note has 1 to ${NOTE_MAX_CHARS} characters.`);
  }

  return { ok: true, file: rebuilt(blocks.map((block, at) => (at === found[0] ? `- ${next}` : block))), wrote: next, removed: old };
}

export function apply(file: string, op: Op, owned: ReadonlySet<string>): Applied {
  const blocks = blocksOf(file);

  switch (op.kind) {
    case OpKind.Remember:
      return remember(blocks, op.text);
    case OpKind.Update:
      return change(blocks, op.match, op.text, owned);
    case OpKind.Forget:
      return change(blocks, op.match, null, owned);
  }
}
