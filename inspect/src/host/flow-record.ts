export enum StepKind {
  Click = 'click',
  Submit = 'submit',
  Navigate = 'navigate',
  Input = 'input',
  Open = 'open',
  Scroll = 'scroll',
  Tool = 'tool',
  Api = 'api'
}

export enum FlowAudience {
  Human = 'human',
  Agent = 'agent'
}

export enum AgentProblemKind {
  AmbiguousTarget = 'ambiguous-target',
  UnlabelledControl = 'unlabelled-control',
  NoFeedback = 'no-feedback',
  SilentError = 'silent-error',
  MissingStructure = 'missing-structure'
}

export type AgentFinding = { step: number; kind: AgentProblemKind; message: string; suggestion?: string; selector?: string; route?: string };

export type StepRect = { x: number; y: number; w: number; h: number };

export type StepBox = { x: number; y: number; w: number; h: number };

export type Gesture =
  | { type: 'hover' }
  | { type: 'key'; keys: string[] }
  | { type: 'scroll'; within: string; top: number; left: number }
  | { type: 'drag'; dx: number; dy: number; pointer?: string; from?: { x: number; y: number } };

export type Step = { url: string; kind: StepKind; label: string; src: string | null; box: StepBox | null; image: string; value?: string; link?: true; nth?: number; name?: string; scroll?: number; endpoint?: string; detail?: string; lost?: boolean; gesture?: Gesture };

export const isHeadlessStep = (step: Pick<Step, 'kind'>): boolean => step.kind === StepKind.Tool || step.kind === StepKind.Api;

export type Viewport = { w: number; h: number };

export type FlowFork = { flow: string; step: number };

export type Flow = { name: string; slug: string; start: string; viewport: Viewport; steps: Step[]; from?: FlowFork; audience?: FlowAudience; findings?: AgentFinding[] };

export type ReplayReport = { failure: { index: number; reason: string } | null; error: string | null };

export type FlowImage = { path: string; data: string };

export type LoadedFlow = { flow: Flow; images: Record<string, string> };

export type Field = { type?: string; name?: string };

const FLOWS_DIR = '.feega/flows';
const EMPTY_SLUG = 'flow';
const LABEL_MAX = 40;
const VALUE_MAX = 60;
export const MASK = '••••';
const SECRET_TYPES = new Set(['password', 'email', 'tel']);
const SECRET_NAME = /pass|email|mail|phone|tel|card|cvv|cvc|iban|ssn|secret|token/i;
const INDENT = 2;
const ELLIPSIS = '…';

const LABELS: Record<StepKind, (text: string) => string> = {
  [StepKind.Click]: (text) => `Click ${text}`,
  [StepKind.Submit]: (text) => `Submit ${text}`,
  [StepKind.Input]: (text) => `Type in ${text}`,
  [StepKind.Open]: (text) => `Open ${text}`,
  [StepKind.Navigate]: (text) => `Go to ${text}`,
  [StepKind.Scroll]: (text) => `Scroll to ${text}`,
  [StepKind.Tool]: (text) => `Call ${text}`,
  [StepKind.Api]: (text) => `Request ${text}`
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


export const imagePath = (slug: string, index: number) => `${slug}/${String(index + 1).padStart(2, '0')}.webp`;

export const withImagePaths = (flow: Flow): Flow => ({ ...flow, steps: flow.steps.map((step, index) => ({ ...step, image: isHeadlessStep(step) ? (step.image ?? '') : (step.image || imagePath(flow.slug, index)) })) });

function relocated(step: Step, box: StepBox | null | undefined): Step {
  if (box === undefined) {
    return step;
  }
  const { lost: _lost, ...kept } = step;

  return box ? { ...kept, box } : { ...kept, box, lost: true };
}

export const withBoxes = (flow: Flow, boxes: Record<number, StepBox | null>): Flow => ({ ...flow, steps: flow.steps.map((step, index) => relocated(step, boxes[index])) });

export const withScrolls = (flow: Flow, scrolls: Record<number, number>): Flow => ({ ...flow, steps: flow.steps.map((step, index) => (index in scrolls ? { ...step, scroll: scrolls[index] } : step)) });

export enum PictureStore {
  Repo = 'repo',
  Cache = 'cache'
}

export enum Reveal {
  Hidden = 'hidden',
  Step = 'step'
}

export type Inserted = { index: number; step: Step };

const pictureNumber = (image: string) => Number(/(\d+)\.webp$/.exec(image)?.[1] ?? 0);

export function insertedFlow(flow: Flow, inserted: Inserted[]): Flow {
  const steps = [...flow.steps];
  for (const { index, step } of [...inserted].sort((a, b) => a.index - b.index)) {
    const latest = Math.max(steps.length, ...steps.map((one) => pictureNumber(one.image)));
    steps.splice(index, 0, { ...step, image: imagePath(flow.slug, latest) });
  }

  return { ...flow, steps };
}

export const stepWithoutPicture = (flow: Flow): number => flow.steps.findIndex((step) => !isHeadlessStep(step) && !step.image);

export function labelOf(kind: StepKind, text: string, fallback = 'element'): string {
  const clean = text.trim();
  if (kind === StepKind.Navigate) {
    return LABELS[kind](clean || fallback);
  }

  return LABELS[kind](clean ? `'${shorten(clean, LABEL_MAX)}'` : fallback);
}

type GestureOf<Type> = Extract<Gesture, { type: Type }>;

type GestureRule<Type> = { valid: (gesture: GestureOf<Type>) => boolean; label: (gesture: GestureOf<Type>, named: string) => string };

const ARROW_PREFIX = /^Arrow/;

export const keyNames = (keys: string[]): string[] => keys.map((key) => key.replace(ARROW_PREFIX, ''));

const directionOf = ({ dx, dy }: GestureOf<'drag'>) => (Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');

const GESTURES: { [Type in Gesture['type']]: GestureRule<Type> } = {
  hover: { valid: () => true, label: (_, named) => `Hover ${named || 'element'}` },
  key: { valid: ({ keys }) => Array.isArray(keys) && keys.every(isText), label: ({ keys }, named) => `Press ${keyNames(keys).join(', ')}${named && ` in ${named}`}` },
  scroll: { valid: ({ within, top, left }) => isText(within) && isNumber(top) && isNumber(left), label: (_, named) => `Scroll inside ${named || 'a list'}` },
  drag: { valid: ({ dx, dy }) => isNumber(dx) && isNumber(dy), label: (gesture, named) => `Drag ${named || 'element'} ${directionOf(gesture)}` }
};

const ruleOf = (gesture: Gesture) => GESTURES[gesture.type] as GestureRule<Gesture['type']> | undefined;

export function stepLabel(kind: StepKind, text: string, gesture?: Gesture): string {
  const rule = gesture && ruleOf(gesture);
  if (!rule) {
    return labelOf(kind, text);
  }
  const clean = text.trim();

  return rule.label(gesture, clean && `'${shorten(clean, LABEL_MAX)}'`);
}

function isGesture(value: unknown): value is Gesture | undefined {
  if (value === undefined) {
    return true;
  }
  if (typeof value !== 'object' || value === null || !isText((value as Gesture).type)) {
    return false;
  }

  return ruleOf(value as Gesture)?.valid(value as GestureOf<Gesture['type']>) ?? true;
}

export function maskedValue(field: Field, value: string): string {
  if (SECRET_TYPES.has(field.type ?? '') || SECRET_NAME.test(field.name ?? '')) {
    return MASK;
  }

  return shorten(value, VALUE_MAX);
}

export const serializeFlow = (flow: Flow): string => `${JSON.stringify(flow, null, INDENT)}\n`;

const BOX_PRECISION = 10000;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

const rounded = (value: number) => Math.round(value * BOX_PRECISION) / BOX_PRECISION;

export function boxOf(rect: StepRect | null | undefined, viewport: Viewport): StepBox | null {
  if (!rect || viewport.w <= 0 || viewport.h <= 0) {
    return null;
  }
  const left = clamp(rect.x / viewport.w);
  const top = clamp(rect.y / viewport.h);
  const right = clamp((rect.x + rect.w) / viewport.w);
  const bottom = clamp((rect.y + rect.h) / viewport.h);
  if (right <= left || bottom <= top) {
    return null;
  }

  return { x: rounded(left), y: rounded(top), w: rounded(right - left), h: rounded(bottom - top) };
}

const KINDS = new Set<string>(Object.values(StepKind));
const AUDIENCES = new Set<string>(Object.values(FlowAudience));
const PROBLEM_KINDS = new Set<string>(Object.values(AgentProblemKind));
const isText = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number';
const isOptText = (value: unknown): value is string | undefined => value === undefined || isText(value);

function isRect(value: unknown): value is StepRect | null | undefined {
  if (value === null || value === undefined) {
    return true;
  }
  const rect = value as StepRect;

  return typeof value === 'object' && [rect.x, rect.y, rect.w, rect.h].every(isNumber);
}

const isFraction = (value: unknown) => isNumber(value) && value >= 0 && value <= 1;

function isBox(value: unknown): value is StepBox | null | undefined {
  if (value === null || value === undefined) {
    return true;
  }
  const box = value as StepBox;

  return typeof value === 'object' && [box.x, box.y, box.w, box.h].every(isFraction);
}

const isViewport = (value: unknown): value is Viewport => typeof value === 'object' && value !== null && isNumber((value as Viewport).w) && isNumber((value as Viewport).h);

type SavedStep = Omit<Step, 'box' | 'url' | 'image'> & { url?: string; image?: string; box?: StepBox | null; rect?: StepRect | null };

function isStep(value: unknown): value is SavedStep {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const step = value as SavedStep;
  const urlValid = KINDS.has(step.kind) && isHeadlessStep(step) ? isOptText(step.url) : isText(step.url);

  return urlValid && KINDS.has(step.kind) && isText(step.label) && (step.src === null || isText(step.src)) && isRect(step.rect) && isBox(step.box) && isOptText(step.image) && isOptText(step.value) && (step.nth === undefined || isNumber(step.nth)) && isOptText(step.name) && (step.scroll === undefined || isNumber(step.scroll)) && isOptText(step.endpoint) && isOptText(step.detail) && isGesture(step.gesture);
}

const isFork = (value: unknown): value is FlowFork => typeof value === 'object' && value !== null && isText((value as FlowFork).flow) && Number.isInteger((value as FlowFork).step) && (value as FlowFork).step >= 1;

function isFinding(value: unknown): value is AgentFinding {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const finding = value as AgentFinding;

  return Number.isInteger(finding.step) && finding.step >= 0 && PROBLEM_KINDS.has(finding.kind) && isText(finding.message) && isOptText(finding.suggestion) && isOptText(finding.selector) && isOptText(finding.route);
}

const cleanFinding = ({ step, kind, message, suggestion, selector, route }: AgentFinding): AgentFinding => ({
  step,
  kind,
  message,
  ...(suggestion === undefined ? {} : { suggestion }),
  ...(selector === undefined ? {} : { selector }),
  ...(route === undefined ? {} : { route })
});

const validFindings = (value: unknown): value is AgentFinding[] | undefined => value === undefined || (Array.isArray(value) && value.every(isFinding));

function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function migrated({ rect, box, url, image, ...step }: SavedStep, viewport: Viewport): Step {
  return { ...step, url: url ?? '', image: image ?? '', box: box ?? boxOf(rect, viewport) };
}

export function parseFlow(text: string): Flow | null {
  const found = jsonOf(text) as Flow | null;
  if (!found || !isText(found.name) || !isText(found.slug) || !isText(found.start) || !isViewport(found.viewport) || !Array.isArray(found.steps) || !found.steps.every(isStep) || (found.from !== undefined && !isFork(found.from)) || (found.audience !== undefined && !AUDIENCES.has(found.audience)) || !validFindings(found.findings)) {
    return null;
  }

  return withImagePaths({
    name: found.name,
    slug: found.slug,
    start: found.start,
    viewport: found.viewport,
    steps: found.steps.map((step) => migrated(step as SavedStep, found.viewport)),
    audience: found.audience ?? FlowAudience.Human,
    ...(found.from === undefined ? {} : { from: { flow: found.from.flow, step: found.from.step } }),
    ...(found.findings === undefined ? {} : { findings: found.findings.map(cleanFinding) })
  });
}
