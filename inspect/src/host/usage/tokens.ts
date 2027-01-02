export type Tokens = { input: number; output: number; cachedRead: number; cachedWrite: number };

export type RawCount = {
  inputTokens: number;
  outputTokens: number;
  thoughtTokens?: number;
  cachedReadTokens?: number;
  cachedInputTokens?: number;
  cachedWriteTokens?: number;
  cacheWriteInputTokens?: number;
};

export type TurnUsage = { id: string; model: string; usage: RawCount | null; rows: { model: string; count: RawCount }[] };

export type ModelTokens = { model: string; tokens: Tokens };

export enum Program {
  Claude = 'claude',
  Codex = 'codex',
  OpenCode = 'opencode',
  Gemini = 'gemini'
}

type Shape = { byModel: boolean; cacheInInput: boolean; thoughtApart: boolean };

const SHAPES: Record<Program, Shape> = {
  [Program.Claude]: { byModel: true, cacheInInput: false, thoughtApart: false },
  [Program.Codex]: { byModel: true, cacheInInput: false, thoughtApart: false },
  [Program.OpenCode]: { byModel: false, cacheInInput: false, thoughtApart: true },
  [Program.Gemini]: { byModel: false, cacheInInput: true, thoughtApart: true }
};

const PROGRAM_OF_AGENT: Record<string, Program> = { claude: Program.Claude, feega: Program.Claude, codex: Program.Codex, opencode: Program.OpenCode, gemini: Program.Gemini };

const MODEL_NAME_LIMIT = 80;
const COUNT_KEYS = ['inputTokens', 'outputTokens', 'thoughtTokens', 'cachedReadTokens', 'cachedInputTokens', 'cachedWriteTokens', 'cacheWriteInputTokens'] as const;

type Reply = { usage?: unknown; _meta?: { quota?: { model_usage?: unknown } } | null };

export const programOf = (agent: string, elsewhere: boolean): Program | null => (elsewhere ? Program.OpenCode : (PROGRAM_OF_AGENT[agent] ?? null));

const named = (model: unknown): string => (typeof model === 'string' ? model.slice(0, MODEL_NAME_LIMIT) : '');

const countOf = (given: unknown): RawCount | null => {
  const source = (given ?? {}) as Record<string, unknown>;
  const kept = Object.fromEntries(COUNT_KEYS.filter((key) => Number.isFinite(source[key]) && (source[key] as number) >= 0).map((key) => [key, source[key] as number]));

  return 'inputTokens' in kept && 'outputTokens' in kept ? (kept as unknown as RawCount) : null;
};

const rowsOf = (given: unknown): TurnUsage['rows'] => {
  if (!Array.isArray(given)) {
    return [];
  }

  return given.flatMap((row) => {
    const count = countOf(row?.token_count);

    return count ? [{ model: named(row.model), count }] : [];
  });
};

export function turnOf(reply: unknown, model: string, id: string): TurnUsage | null {
  const { usage, _meta } = (reply ?? {}) as Reply;
  const rows = rowsOf(_meta?.quota?.model_usage);
  const total = countOf(usage);
  if (!total && !rows.length) {
    return null;
  }
  const only = Array.isArray(_meta?.quota?.model_usage) && _meta.quota.model_usage.length === 1 ? named(_meta.quota.model_usage[0]?.model) : '';

  return { id, model: only || named(model), usage: total, rows };
}

const tokensOf = ({ cacheInInput, thoughtApart }: Shape, count: RawCount): Tokens => {
  const cachedRead = count.cachedReadTokens ?? count.cachedInputTokens ?? 0;

  return {
    input: cacheInInput ? Math.max(0, count.inputTokens - cachedRead) : count.inputTokens,
    output: count.outputTokens + (thoughtApart ? (count.thoughtTokens ?? 0) : 0),
    cachedRead,
    cachedWrite: count.cachedWriteTokens ?? count.cacheWriteInputTokens ?? 0
  };
};

export function counted(program: Program, turn: TurnUsage): ModelTokens[] {
  const shape = SHAPES[program];
  if (shape.byModel && turn.rows.length) {
    return turn.rows.map(({ model, count }) => ({ model, tokens: tokensOf(shape, count) }));
  }

  return turn.usage ? [{ model: turn.model, tokens: tokensOf(shape, turn.usage) }] : [];
}
