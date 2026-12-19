import { loadFlows, saveFlow } from './flow-files';
import { isHeadlessStep, parseFlow, slugOf, withImagePaths, type Flow, type ReplayReport } from './flow-record';

export type { ReplayReport };

export type AgentSave = { ok: true; slug: string; pictures: number } | { ok: false; error: string };

export type AgentFlowDeps = { root: () => string; replay: (slug: string) => Promise<ReplayReport>; show: () => Promise<unknown>; settleMs?: number };

const DEFAULT_VIEWPORT = { w: 1280, h: 800 };
const SETTLE_TRIES = 20;
const SETTLE_MS = 100;
const NO_STEPS = 'A flow needs at least one step.';
const FIX_AND_SAVE = 'Fix that step and save the flow again.';

type RawStep = { url?: unknown; kind?: unknown; label?: unknown; src?: unknown; rect?: unknown; value?: unknown; nth?: unknown; name?: unknown; endpoint?: unknown; detail?: unknown };

type RawFlow = { name?: unknown; slug?: unknown; start?: unknown; viewport?: unknown; steps?: unknown; from?: unknown; audience?: unknown; findings?: unknown };

const stepOf = (step: RawStep) => ({ ...step, src: step.src ?? null, rect: step.rect ?? null, image: '' });

export function parseAgentFlow(raw: unknown): Flow | string {
  const { name, slug, start, viewport, steps, from, audience, findings } = (raw ?? {}) as RawFlow;
  if (!Array.isArray(steps) || steps.length === 0) {
    return NO_STEPS;
  }
  const text = typeof name === 'string' ? name : '';
  const base = { name: text, slug: typeof slug === 'string' ? slug : slugOf(text), start, viewport: viewport ?? DEFAULT_VIEWPORT, steps: steps.map((step) => stepOf(step as RawStep)) };
  const draft = { ...base, ...(from === undefined ? {} : { from }), ...(audience === undefined ? {} : { audience }), ...(findings === undefined ? {} : { findings }) };
  const flow = parseFlow(JSON.stringify(draft));
  if (flow) {
    return withImagePaths(flow);
  }
  const broken = base.steps.findIndex((step) => parseFlow(JSON.stringify({ ...base, steps: [step] })) === null);
  if (broken >= 0) {
    return `Step ${broken + 1} is not valid: it needs url (optional for tool/api), kind (click, submit, navigate, input, open, tool or api) and label.`;
  }

  return 'A flow needs a name, a start route and valid metadata (from, audience, findings).';
}

const NO_PANEL = 'The Feega panel did not answer. Open the Feega panel and wait for the page to load.';
const NO_REPLAY = 'Feega could not replay the flow. Open the Flows map and try again.';

export const replayVia = (ask: (slug: string) => Promise<{ text: string | null } | null>) => async (slug: string): Promise<ReplayReport> => {
  const reply = await ask(slug);
  if (!reply) {
    return { failure: null, error: NO_PANEL };
  }

  return reply.text ? JSON.parse(reply.text) : { failure: null, error: NO_REPLAY };
};

const stepName =(flow: Flow, index: number) => `Step ${index + 1} (${flow.steps[index].label})`;

const firstMissing = (flow: Flow, images: Record<string, string>) => flow.steps.findIndex((step) => !isHeadlessStep(step) && !images[step.image]);

async function missingStep(root: string, flow: Flow, settleMs: number): Promise<number> {
  let missing = 0;
  for (let attempt = 0; attempt < SETTLE_TRIES; attempt++) {
    const found = (await loadFlows(root)).find((one) => one.flow.slug === flow.slug);
    missing = found ? firstMissing(flow, found.images) : 0;
    if (missing < 0) {
      return missing;
    }
    await new Promise((resolve) => setTimeout(resolve, settleMs));
  }

  return missing;
}

export async function saveForAgent({ root, replay, show, settleMs = SETTLE_MS }: AgentFlowDeps, raw: unknown): Promise<AgentSave> {
  const flow = parseAgentFlow(raw);
  if (typeof flow === 'string') {
    return { ok: false, error: flow };
  }
  await saveFlow(root(), flow, []);
  await show();

  if (flow.steps.every(isHeadlessStep)) {
    return { ok: true, slug: flow.slug, pictures: 0 };
  }

  const report = await replay(flow.slug);
  if (report.error) {
    return { ok: false, error: report.error };
  }
  if (report.failure) {
    return { ok: false, error: `${stepName(flow, report.failure.index)} failed: ${report.failure.reason}. ${FIX_AND_SAVE}` };
  }
  const missing = await missingStep(root(), flow, settleMs);
  if (missing >= 0) {
    return { ok: false, error: `${stepName(flow, missing)} has no valid picture. ${FIX_AND_SAVE}` };
  }

  return { ok: true, slug: flow.slug, pictures: flow.steps.filter((step) => !isHeadlessStep(step)).length };
}
