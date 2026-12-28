import { ActionClass, isMultiAction, type ToolFacts } from '../governance/action-class';
import { decide } from '../governance/decide';
import { reviewed, type Review } from '../governance/auto-reviewer';
import type { TaintSource } from '../governance/taint';
import { CAUTIOUS, Mode, allMode, type Caution, type PolicyTable, type Rules } from '../governance/policy-table';
import type { OptionView } from './agent-session';

export enum Policy {
  Ask = 'ask',
  Edits = 'edits',
  Auto = 'auto'
}

export type PolicyRow = { id: Policy; name: string; hint: string; danger: boolean };

export const POLICY_ROWS: PolicyRow[] = [
  { id: Policy.Ask, name: 'Ask every time', hint: 'Every tool call waits for your answer.', danger: false },
  { id: Policy.Edits, name: 'Allow edits, ask for commands', hint: 'File edits and reads go through; commands and fetches ask.', danger: false },
  { id: Policy.Auto, name: 'Auto', hint: 'No prompts in normal work. Hard blocks, your rules and untrusted content still stop or ask.', danger: false }
];

const ASKING: PolicyTable = { ...allMode(Mode.Ask), [ActionClass.Show]: Mode.Allow };

export const PRESETS: Record<Policy, PolicyTable> = {
  [Policy.Ask]: ASKING,
  [Policy.Edits]: { ...ASKING, [ActionClass.Read]: Mode.Allow, [ActionClass.Edit]: Mode.Allow },
  [Policy.Auto]: allMode(Mode.Allow)
};

export const CAUTION: Record<Policy, Caution> = {
  [Policy.Ask]: CAUTIOUS,
  [Policy.Edits]: CAUTIOUS,
  [Policy.Auto]: { taintAsks: [ActionClass.Send], policyFileAsks: false }
};

export type Stance = Policy | Rules;

export type Answer = { mode: Mode; optionId: string | null; reason?: string };

export const rulesOf = (stance: Stance): Rules => (typeof stance === 'string' ? { table: PRESETS[stance], caution: CAUTION[stance] } : stance);

export const isPolicy = (value: unknown): value is Policy => POLICY_ROWS.some((row) => row.id === value);

export function answerOf(stance: Stance, tool: ToolFacts, options: OptionView[], taint: TaintSource[] = [], review?: Review): Answer {
  const decision = decide(rulesOf(stance), tool, taint);
  const { mode, reason } = review ? reviewed(decision, review) : decision;
  const once = options.find((o) => o.allows && !o.always)?.id ?? null;
  const allowing = once ?? (isMultiAction(tool) ? null : (options.find((o) => o.allows)?.id ?? null));
  const rejecting = options.find((o) => !o.allows)?.id ?? null;
  if (mode === Mode.Allow && allowing !== null) {
    return { mode, optionId: allowing };
  }
  if (mode === Mode.Block) {
    return { mode, optionId: rejecting, ...(reason && { reason }) };
  }

  return { mode: Mode.Ask, optionId: null, ...(reason && { reason }) };
}

const LEGACY_AUTO = 'all';

const current = (value: unknown): unknown => (value === LEGACY_AUTO ? Policy.Auto : value);

export const policyOf = (saved: unknown, configured: unknown): Policy => [current(saved), current(configured)].find(isPolicy) ?? Policy.Auto;
