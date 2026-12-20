import { ActionClass, type ToolFacts } from '../governance/action-class';
import { decide } from '../governance/decide';
import { reviewed, type Review } from '../governance/auto-reviewer';
import type { TaintSource } from '../governance/taint';
import { Mode, allMode, type PolicyTable, type Rules } from '../governance/policy-table';
import type { OptionView } from './agent-session';

export enum Policy {
  Ask = 'ask',
  Edits = 'edits',
  All = 'all'
}

export type PolicyRow = { id: Policy; name: string; hint: string; danger: boolean };

export const POLICY_ROWS: PolicyRow[] = [
  { id: Policy.Ask, name: 'Ask every time', hint: 'Every tool call waits for your answer.', danger: false },
  { id: Policy.Edits, name: 'Allow edits, ask for commands', hint: 'File edits and reads go through; commands and fetches ask.', danger: false },
  { id: Policy.All, name: 'Allow all', hint: 'The agent runs anything without asking.', danger: true }
];

export const PRESETS: Record<Policy, PolicyTable> = {
  [Policy.Ask]: allMode(Mode.Ask),
  [Policy.Edits]: { ...allMode(Mode.Ask), [ActionClass.Read]: Mode.Allow, [ActionClass.Edit]: Mode.Allow },
  [Policy.All]: allMode(Mode.Allow)
};

export type Stance = Policy | Rules;

export type Answer = { mode: Mode; optionId: string | null; reason?: string };

export const rulesOf = (stance: Stance): Rules => (typeof stance === 'string' ? { table: PRESETS[stance] } : stance);

export const isPolicy = (value: unknown): value is Policy => POLICY_ROWS.some((row) => row.id === value);

export function answerOf(stance: Stance, tool: ToolFacts, options: OptionView[], taint: TaintSource[] = [], review?: Review): Answer {
  const decision = decide(rulesOf(stance), tool, taint);
  const { mode, reason } = review ? reviewed(decision, review) : decision;
  const allowing = options.find((o) => o.allows)?.id ?? null;
  const rejecting = options.find((o) => !o.allows)?.id ?? null;
  if (mode === Mode.Allow && allowing !== null) {
    return { mode, optionId: allowing };
  }
  if (mode === Mode.Block) {
    return { mode, optionId: rejecting, ...(reason && { reason }) };
  }

  return { mode: Mode.Ask, optionId: null, ...(reason && { reason }) };
}

export const policyOf = (saved: unknown, configured: unknown): Policy => [saved, configured].find(isPolicy) ?? Policy.Ask;
