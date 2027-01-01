import type { Launch } from './agent-session';

const shown = (tokens: number): string => (tokens >= 1_000_000 ? `${tokens / 1_000_000}M` : `${Math.round(tokens / 1000)}K`);

export enum CompactChoice {
  Agent = 'agent',
  Tokens = 'tokens'
}

export type CompactSetting = { kind: CompactChoice.Agent } | { kind: CompactChoice.Tokens; tokens: number };

export type CompactSettings = { all: CompactSetting; providers: Record<string, CompactSetting> };

export type CompactTarget = { scope: 'all' } | { scope: 'provider'; provider: string } | { scope: 'chat'; chat: string };

export const NO_COMPACT: CompactSettings = { all: { kind: CompactChoice.Agent }, providers: {} };

export const effectiveSetting = (settings: CompactSettings, provider: string, own?: CompactSetting): CompactSetting => own ?? settings.providers[provider] ?? settings.all;

export const PRESETS = [300_000, 400_000, 500_000];

export const MIN_TOKENS = 100_000;

export const MIN_NOTE = 'At least 100k: below that the agent compacts every few turns.';

const SUFFIX: Record<string, number> = { k: 1000, m: 1_000_000 };

export function parseTokens(raw: string): number | null {
  const found = /^(\d+(?:\.\d+)?)\s*([km]?)$/i.exec(raw.trim());
  if (!found) {
    return null;
  }
  const tokens = Math.round(Number(found[1]) * (SUFFIX[found[2].toLowerCase()] ?? 1));

  return tokens > 0 ? tokens : null;
}

export const choicesFor = (limit: number | null): number[] => (limit === null ? [] : PRESETS.filter((each) => each <= limit));

export type Resolved = { tokens: number | null; note: string | null };

export function resolveCompaction(setting: CompactSetting, limit: number | null): Resolved {
  if (setting.kind === CompactChoice.Agent) {
    return { tokens: null, note: null };
  }
  if (limit !== null && setting.tokens > limit) {
    return { tokens: null, note: `This model has ${shown(limit)}, below ${shown(setting.tokens)}. The agent's limit applies.` };
  }

  return { tokens: setting.tokens, note: null };
}

type Apply = (launch: Launch, tokens: number, limit: number | null) => Launch;

const withEnv = (launch: Launch, env: Record<string, string>): Launch => ({ ...launch, env: { ...launch.env, ...env } });

const configOf = (launch: Launch): object => JSON.parse(launch.env?.OPENCODE_CONFIG_CONTENT ?? '{}');

export const Compaction: Record<string, Apply | undefined> = {
  claude: (launch, tokens) => withEnv(launch, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: String(tokens) }),
  codex: (launch, tokens) => withEnv(launch, { CODEX_CONFIG: JSON.stringify({ model_auto_compact_token_limit: tokens }) }),
  opencode: (launch, tokens, limit) => (limit === null ? launch : withEnv(launch, { OPENCODE_CONFIG_CONTENT: JSON.stringify({ ...configOf(launch), compaction: { buffer: limit - tokens } }) }))
};

export const hasCompaction = (provider: string): boolean => Compaction[provider] !== undefined;

export function withCompaction(launch: Launch, provider: string, tokens: number | null, limit: number | null): Launch {
  const apply = Compaction[provider];

  return apply && tokens !== null ? apply(launch, tokens, limit) : launch;
}

export type MeterLine = { text: string; markAt: number | null; note: string | null };

export function meterLine(used: number, size: number, setting: CompactSetting, supported: boolean, who: string): MeterLine {
  const head = `${shown(used)} of ${shown(size)}`;
  if (!supported) {
    return { text: `${head}, decided by ${who}`, markAt: null, note: null };
  }
  const { tokens, note } = resolveCompaction(setting, size);

  return tokens === null ? { text: `${head}, compacts at the agent's limit`, markAt: null, note } : { text: `${head}, compacts at ${shown(tokens)}`, markAt: Math.min(100, Math.round((tokens / size) * 100)), note };
}
