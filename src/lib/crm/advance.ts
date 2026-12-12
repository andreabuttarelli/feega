import { Stage } from './stages';
import { EventKind } from './types';

type Advance = { from: readonly Stage[]; to: Stage };

const ADVANCES: Partial<Record<EventKind, Advance>> = {
  [EventKind.EmailSent]: { from: [Stage.Lead], to: Stage.Contacted },
  [EventKind.Reply]: { from: [Stage.Lead, Stage.Contacted], to: Stage.Replied }
};

export function stageAfter(kind: EventKind, current: Stage): Stage | null {
  const advance = ADVANCES[kind];

  return advance?.from.includes(current) ? advance.to : null;
}
