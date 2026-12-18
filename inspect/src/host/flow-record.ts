export enum StepKind {
  Click = 'click',
  Submit = 'submit',
  Navigate = 'navigate',
  Input = 'input',
  Open = 'open'
}

export enum NoteTone {
  Neutral = 'neutral',
  Orange = 'orange',
  Blue = 'blue'
}

export type StepRect = { x: number; y: number; w: number; h: number };

export type Step = { url: string; kind: StepKind; label: string; src: string | null; rect: StepRect | null; image: string; value?: string; nth?: number; name?: string };

export type Viewport = { w: number; h: number };

export type FlowFork = { flow: string; step: number };

export type Flow = { name: string; slug: string; start: string; viewport: Viewport; steps: Step[]; from?: FlowFork };

export type ReplayReport = { failure: { index: number; reason: string } | null; error: string | null };

export type FlowImage = { path: string; data: string };

export type LoadedFlow = { flow: Flow; images: Record<string, string> };

export type Note = { id: string; x: number; y: number; w: number; h: number; text: string; tone: NoteTone };

export type Field = { type?: string; name?: string };

const FLOWS_DIR = '.feega/flows';
const EMPTY_SLUG = 'flow';
const LABEL_MAX = 40;
const VALUE_MAX = 60;
export const MASK = '••••';
const NOTE_SIZE = { w: 240, h: 160 };
const NOTE_MIN = { w: 160, h: 112 };
export const NOTE_CHROME = 64;
export const NOTE_MAX_H = 480;
const SECRET_TYPES = new Set(['password', 'email', 'tel']);
const SECRET_NAME = /pass|email|mail|phone|tel|card|cvv|cvc|iban|ssn|secret|token/i;
const INDENT = 2;
const ELLIPSIS = '…';

const LABELS: Record<StepKind, (text: string) => string> = {
  [StepKind.Click]: (text) => `Click ${text}`,
  [StepKind.Submit]: (text) => `Submit ${text}`,
  [StepKind.Input]: (text) => `Type in ${text}`,
  [StepKind.Open]: (text) => `Open ${text}`,
  [StepKind.Navigate]: (text) => `Go to ${text}`
};

const shorten = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}${ELLIPSIS}` : text);

export function slugOf(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug || EMPTY_SLUG;
}

export function uniqueSlug(name: string, taken: string[]): string {
  const base = slugOf(name);
  let slug = base;
  for (let n = 2; taken.includes(slug); n++) {
    slug = `${base}-${n}`;
  }

  return slug;
}

export const flowFile = (slug: string) => `${FLOWS_DIR}/${slug}.json`;

export const notesFile = () => `${FLOWS_DIR}/notes.json`;

export const imagePath = (slug: string, index: number) => `${slug}/${String(index + 1).padStart(2, '0')}.webp`;

export const withImagePaths = (flow: Flow): Flow => ({ ...flow, steps: flow.steps.map((step, index) => ({ ...step, image: step.image || imagePath(flow.slug, index) })) });

export const stepWithoutPicture = (flow: Flow): number => flow.steps.findIndex((step) => !step.image);

export function labelOf(kind: StepKind, text: string, fallback = 'element'): string {
  const clean = text.trim();
  if (kind === StepKind.Navigate) {
    return LABELS[kind](clean || fallback);
  }

  return LABELS[kind](clean ? `'${shorten(clean, LABEL_MAX)}'` : fallback);
}

export function maskedValue(field: Field, value: string): string {
  if (SECRET_TYPES.has(field.type ?? '') || SECRET_NAME.test(field.name ?? '')) {
    return MASK;
  }

  return shorten(value, VALUE_MAX);
}

export const serializeFlow = (flow: Flow): string => `${JSON.stringify(flow, null, INDENT)}\n`;

const KINDS = new Set<string>(Object.values(StepKind));
const TONES = new Set<string>(Object.values(NoteTone));
const isText = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number';

function isRect(value: unknown): value is StepRect | null {
  if (value === null) {
    return true;
  }
  const rect = value as StepRect;

  return typeof value === 'object' && [rect.x, rect.y, rect.w, rect.h].every(isNumber);
}

const isViewport = (value: unknown): value is Viewport => typeof value === 'object' && value !== null && isNumber((value as Viewport).w) && isNumber((value as Viewport).h);

function isStep(value: unknown): value is Step {
  const step = value as Step;

  return typeof value === 'object' && value !== null && isText(step.url) && KINDS.has(step.kind) && isText(step.label) && (step.src === null || isText(step.src)) && isRect(step.rect) && (step.image === undefined || isText(step.image)) && (step.value === undefined || isText(step.value)) && (step.nth === undefined || isNumber(step.nth)) && (step.name === undefined || isText(step.name));
}

const isFork = (value: unknown): value is FlowFork => typeof value === 'object' && value !== null && isText((value as FlowFork).flow) && Number.isInteger((value as FlowFork).step) && (value as FlowFork).step >= 1;

function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function parseFlow(text: string): Flow | null {
  const found = jsonOf(text) as Flow | null;
  if (!found || !isText(found.name) || !isText(found.slug) || !isText(found.start) || !isViewport(found.viewport) || !Array.isArray(found.steps) || !found.steps.every(isStep) || (found.from !== undefined && !isFork(found.from))) {
    return null;
  }

  return withImagePaths({ name: found.name, slug: found.slug, start: found.start, viewport: found.viewport, steps: found.steps, ...(found.from === undefined ? {} : { from: { flow: found.from.flow, step: found.from.step } }) });
}

export const newNote = (id: string, at: { x: number; y: number }): Note => ({ id, x: at.x, y: at.y, ...NOTE_SIZE, text: '', tone: NoteTone.Neutral });

export const resizeNote = (note: Note, w: number, h: number): Note => ({ ...note, w: Math.max(w, NOTE_MIN.w), h: Math.max(h, NOTE_MIN.h) });

export const growNote = (note: Note, textHeight: number): Note => ({ ...note, h: Math.max(note.h, Math.min(textHeight + NOTE_CHROME, NOTE_MAX_H)) });

export const serializeNotes = (notes: Note[]): string => `${JSON.stringify(notes, null, INDENT)}\n`;

export function parseNotes(text: string): Note[] {
  const found = jsonOf(text);
  if (!Array.isArray(found)) {
    return [];
  }

  return found.filter((note: Note) => note && isText(note.id) && isText(note.text) && [note.x, note.y, note.w, note.h].every(isNumber) && TONES.has(note.tone));
}
