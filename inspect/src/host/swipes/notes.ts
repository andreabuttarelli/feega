import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { plainName } from '../plain-name';
import { refusalOf } from './plain-title';

export const NOTES_DIR = join('.feega', 'inbox');

export const MAX_ANSWERS = 3;
export const MAX_BODY_CHARS = 4000;
export const MAX_ANSWER_CHARS = 30;

const JSON_END = '.json';
const IGNORE_ALL = '*\n';

export enum NoteState {
  Waiting = 'waiting',
  Closed = 'closed'
}

export type NoteDraft = { agent: string; chat: string; title: string; body: string; answers: string[] };

export type Note = NoteDraft & { id: string; at: number; state: NoteState };

type Deps = { root: () => string; now: () => number; newId: () => string };

const faultOf = ({ title, body, answers }: NoteDraft): string | null => {
  if (!body.trim()) {
    return 'The message has no text';
  }
  if (body.length > MAX_BODY_CHARS) {
    return `The message is longer than ${MAX_BODY_CHARS} characters. Keep what the user needs to decide`;
  }
  if (answers.length === 0 || answers.length > MAX_ANSWERS) {
    return `Give 1 to ${MAX_ANSWERS} answers the user can press`;
  }
  if (answers.some((answer) => !answer.trim() || answer.length > MAX_ANSWER_CHARS)) {
    return `Each answer needs 1 to ${MAX_ANSWER_CHARS} characters`;
  }
  if (new Set(answers).size !== answers.length) {
    return 'Two answers are the same';
  }

  return refusalOf(title);
};

export async function privateDir(root: string): Promise<void> {
  await mkdir(join(root, NOTES_DIR), { recursive: true });
  await writeFile(join(root, NOTES_DIR, '.gitignore'), IGNORE_ALL);
}

export function noteStore({ root, now, newId }: Deps) {
  const dir = () => join(root(), NOTES_DIR);
  const fileOf = (id: string) => join(dir(), `${plainName(id)}${JSON_END}`);

  async function save(note: Note): Promise<void> {
    await privateDir(root());
    await writeFile(fileOf(note.id), `${JSON.stringify(note, null, 2)}\n`);
  }

  async function load(id: string): Promise<Note | null> {
    const text = await readFile(fileOf(id), 'utf8').catch(() => null);
    if (text === null) {
      return null;
    }
    try {
      return JSON.parse(text) as Note;
    } catch {
      return null;
    }
  }

  async function waiting(): Promise<Note[]> {
    const names = await readdir(dir()).catch(() => [] as string[]);
    const all = await Promise.all(names.filter((name) => name.endsWith(JSON_END)).map((name) => load(name.slice(0, -JSON_END.length))));

    return all.flatMap((note) => (note?.state === NoteState.Waiting ? [note] : [])).sort((a, b) => a.at - b.at);
  }

  async function post(draft: NoteDraft): Promise<Note> {
    const fault = faultOf(draft);
    if (fault) {
      throw new Error(fault);
    }
    const note: Note = { ...draft, id: newId(), at: now(), state: NoteState.Waiting };
    await save(note);

    return note;
  }

  async function move(id: string, state: NoteState): Promise<Note | null> {
    const found = await load(id);
    found && (await save({ ...found, state }));

    return found;
  }

  return { waiting, post, load, close: (id: string) => move(id, NoteState.Closed), reopen: (id: string) => move(id, NoteState.Waiting) };
}

export type NoteStore = ReturnType<typeof noteStore>;
