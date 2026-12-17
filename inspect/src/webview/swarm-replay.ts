import { ActionKind, type Doing } from '../swarm/types';
import { Act, type Step } from './swarm-scenario';

const KIND: Record<Act, string> = { [Act.Click]: 'click', [Act.Hover]: 'hover', [Act.Type]: 'input', [Act.Scroll]: 'scroll' };

export const LOCATE = (text: string) => ({ kind: 'locate', src: null, text });

export const LOCATE_SELECTOR = (selector: string) => ({ kind: 'locate', src: null, selector });

export const LOCATE_IN_VIEW = (selector: string) => ({ ...LOCATE_SELECTOR(selector), viewport: true });

export const replayOf = (step: Step) => ({ kind: KIND[step.act], src: null, text: step.target.text, ...(step.value === undefined ? {} : { value: step.value }), ...(step.by === undefined ? {} : { by: step.by }) });

export const OBSERVE = { kind: 'observe', src: null };

export function moveStep(move: Doing): object {
  switch (move.kind) {
    case ActionKind.Click:
      return { kind: 'click', src: null, ref: move.ref };
    case ActionKind.Type:
      return { kind: 'input', src: null, ref: move.ref, value: move.text };
    case ActionKind.Scroll:
      return { kind: 'scroll', src: null, by: move.dy };
    case ActionKind.Go:
      return { kind: 'go', url: move.url };
  }
}
