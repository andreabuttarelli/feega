import { CardKind, KIND_RULES, Risk } from './kind-rules';

export enum Sign {
  Undoable = 'undoable',
  Held = 'held',
  Leaves = 'leaves',
  Permanent = 'permanent'
}

export function signOf(kind: CardKind): Sign {
  const rule = KIND_RULES[kind];
  if (rule.risk === Risk.LeavesComputer) {
    return Sign.Leaves;
  }
  if (rule.risk === Risk.Permanent) {
    return Sign.Permanent;
  }

  return rule.yesUndoable ? Sign.Undoable : Sign.Held;
}
