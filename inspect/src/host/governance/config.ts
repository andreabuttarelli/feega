import { statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_BLOCKS, type BlockList } from './hard-blocks';
import { DEFAULT_EXPIRY_MS } from './approvals';
import { DEFAULT_LIMITS, type Caps, type Limits } from './spend';
import { isActionClass, isMode, tableOf, type Caution, type Overrides, type PolicyTable, type Rules } from './policy-table';

export const GOVERNANCE_FILE = join('.feega', 'governance.json');

export type Governance = { policy: { default: Overrides; agents: Record<string, Overrides> }; blocks: BlockList; limits: Limits; approvals: { expiryMs: number }; autoReview: boolean };

export const EMPTY_GOVERNANCE: Governance = { policy: { default: {}, agents: {} }, blocks: NO_BLOCKS, limits: DEFAULT_LIMITS, approvals: { expiryMs: DEFAULT_EXPIRY_MS }, autoReview: false };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const overridesOf = (raw: unknown): Overrides => (isRecord(raw) ? Object.fromEntries(Object.entries(raw).filter(([name, mode]) => isActionClass(name) && isMode(mode))) : {});

const agentsOf = (raw: unknown): Record<string, Overrides> => (isRecord(raw) ? Object.fromEntries(Object.entries(raw).map(([agent, rows]) => [agent, overridesOf(rows)])) : {});

const stringsOf = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((each): each is string => typeof each === 'string') : []);

const blocksOf = (raw: unknown): BlockList => (isRecord(raw) ? { commands: stringsOf(raw.commands), paths: stringsOf(raw.paths) } : NO_BLOCKS);

const countOf = (raw: unknown): number | undefined => (Number.isInteger(raw) && (raw as number) >= 0 ? (raw as number) : undefined);

const capsOf = (raw: unknown): Caps => (isRecord(raw) ? { ...(countOf(raw.runs) !== undefined && { runs: countOf(raw.runs) }), ...(countOf(raw.tokens) !== undefined && { tokens: countOf(raw.tokens) }) } : {});

const capsByName = (raw: unknown): Record<string, Caps> => (isRecord(raw) ? Object.fromEntries(Object.entries(raw).map(([name, caps]) => [name, capsOf(caps)])) : {});

const limitsOf = (raw: unknown): Limits => {
  const given = isRecord(raw) ? raw : {};

  return { project: isRecord(given.project) ? capsOf(given.project) : DEFAULT_LIMITS.project, agents: capsByName(given.agents), routines: capsByName(given.routines) };
};

const MINUTE_MS = 60_000;

const expiryOf = (raw: unknown): number => (isRecord(raw) && typeof raw.expiryMinutes === 'number' && raw.expiryMinutes > 0 ? raw.expiryMinutes * MINUTE_MS : DEFAULT_EXPIRY_MS);

export function parseGovernance(text: string): Governance {
  try {
    const raw: unknown = JSON.parse(text);
    const policy = isRecord(raw) && isRecord(raw.policy) ? raw.policy : {};

    return { policy: { default: overridesOf(policy.default), agents: agentsOf(policy.agents) }, blocks: blocksOf(isRecord(raw) ? raw.blocks : undefined), limits: limitsOf(isRecord(raw) ? raw.limits : undefined), approvals: { expiryMs: expiryOf(isRecord(raw) ? raw.approvals : undefined) }, autoReview: isRecord(raw) && raw.autoReview === true };
  } catch {
    return EMPTY_GOVERNANCE;
  }
}

export const rulesFor = (governance: Governance, base: PolicyTable, agent: string, caution?: Caution): Rules => ({
  table: tableOf(base, governance.policy.default, governance.policy.agents[agent]),
  blocks: governance.blocks,
  review: governance.autoReview,
  caution
});

export function governanceReader(root: () => string): () => Governance {
  let kept: { path: string; mtime: number; value: Governance } | undefined;

  return () => {
    const path = join(root(), GOVERNANCE_FILE);
    try {
      const mtime = statSync(path).mtimeMs;
      if (kept?.path !== path || kept.mtime !== mtime) {
        kept = { path, mtime, value: parseGovernance(readFileSync(path, 'utf8')) };
      }

      return kept.value;
    } catch {
      return EMPTY_GOVERNANCE;
    }
  };
}
