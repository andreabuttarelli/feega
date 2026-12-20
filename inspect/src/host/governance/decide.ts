import { ActionClass, classOf, type ToolFacts } from './action-class';
import { NO_BLOCKS, blockedBy } from './hard-blocks';
import { Mode, type Rules } from './policy-table';

export type Decision = { mode: Mode; actionClass: ActionClass; reason?: string };

export function decide(rules: Rules, tool: ToolFacts): Decision {
  const actionClass = classOf(tool);
  const blocked = blockedBy(tool, rules.blocks ?? NO_BLOCKS);
  if (blocked !== null) {
    return { mode: Mode.Block, actionClass, reason: blocked };
  }

  return { mode: actionClass === ActionClass.Approve ? Mode.Block : rules.table[actionClass], actionClass };
}
