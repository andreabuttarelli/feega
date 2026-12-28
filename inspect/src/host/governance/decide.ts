import { ActionClass, classOf, classesOf, type ToolFacts } from './action-class';
import { CONFINED_REASON, allowedInSetup } from './confined';
import { NO_BLOCKS, blockedBy } from './hard-blocks';
import { CAUTIOUS, Mode, type Rules } from './policy-table';
import type { TaintSource } from './taint';

const NEVER_ASKED = new Set([ActionClass.Show]);
const TIGHTNESS: Record<Mode, number> = { [Mode.Allow]: 0, [Mode.Ask]: 1, [Mode.Block]: 2 };

export type Decision = { mode: Mode; actionClass: ActionClass; reason?: string };

const WRITING_KINDS = new Set(['edit', 'delete', 'move']);
const POLICY_FILE = /(^|\/)\.feega\/governance\.json$/;
const blockedByRules = (actionClass: ActionClass): string => `Blocked by your rules: ${actionClass} is set to block.`;
const POLICY_REASON = 'Asking because this changes the rules agents follow.';

export const isPolicyFile = (path: string): boolean => POLICY_FILE.test(path.replace(/\\/g, '/'));

const changesPolicy = ({ kind, paths }: ToolFacts): boolean => WRITING_KINDS.has(kind) && (paths ?? []).some(isPolicyFile);

const needsYou = (actionClass: ActionClass, taint: TaintSource[]): string | null =>
  taint.length ? `Asking because this run read ${taint.join(' and ')}, so ${actionClass === ActionClass.Send ? 'sending' : 'writing memory'} needs your approval.` : null;

function forClass(rules: Rules, tool: ToolFacts, actionClass: ActionClass, taint: TaintSource[]): Decision {
  if (actionClass === ActionClass.Approve) {
    return { mode: Mode.Block, actionClass };
  }
  const mode = NEVER_ASKED.has(actionClass) ? Mode.Allow : rules.table[actionClass];
  if (mode === Mode.Block) {
    return { mode, actionClass, reason: blockedByRules(actionClass) };
  }
  const caution = rules.caution ?? CAUTIOUS;
  if (changesPolicy(tool) && caution.policyFileAsks) {
    return { mode: Mode.Ask, actionClass, reason: POLICY_REASON };
  }
  const asking = mode === Mode.Allow && caution.taintAsks.includes(actionClass) ? needsYou(actionClass, taint) : null;

  return asking === null ? { mode, actionClass } : { mode: Mode.Ask, actionClass, reason: asking };
}

export function decide(rules: Rules, tool: ToolFacts, taint: TaintSource[] = []): Decision {
  const actionClass = classOf(tool);
  const blocked = blockedBy(tool, rules.blocks ?? NO_BLOCKS);
  if (blocked !== null) {
    return { mode: Mode.Block, actionClass, reason: blocked };
  }
  if (actionClass === ActionClass.Approve) {
    return { mode: Mode.Block, actionClass };
  }
  if (rules.confined) {
    return allowedInSetup(tool) ? { mode: Mode.Allow, actionClass } : { mode: Mode.Block, actionClass, reason: CONFINED_REASON };
  }
  const perStep = classesOf(tool).map((each) => forClass(rules, tool, each, taint));
  const tightest = perStep.reduce((best, next) => (TIGHTNESS[next.mode] > TIGHTNESS[best.mode] ? next : best));

  return { ...tightest, actionClass };
}
