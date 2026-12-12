import { Act, type Step } from './swarm-scenario';

const KIND: Record<Act, string> = { [Act.Click]: 'click', [Act.Hover]: 'hover', [Act.Type]: 'input', [Act.Scroll]: 'scroll' };

export const LOCATE = (text: string) => ({ kind: 'locate', src: null, text });

export const replayOf = (step: Step) => ({ kind: KIND[step.act], src: null, text: step.target.text, ...(step.value === undefined ? {} : { value: step.value }), ...(step.by === undefined ? {} : { by: step.by }) });
