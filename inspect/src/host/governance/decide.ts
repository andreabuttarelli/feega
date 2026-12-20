import { ActionClass, classOf, type ToolFacts } from './action-class';
import { Mode, type Rules } from './policy-table';

export type Decision = { mode: Mode; actionClass: ActionClass };

export function decide(rules: Rules, tool: ToolFacts): Decision {
  const actionClass = classOf(tool);
  const mode = actionClass === ActionClass.Approve ? Mode.Block : rules.table[actionClass];

  return { mode, actionClass };
}
