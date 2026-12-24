import { CardKind, choicesOf, keepPick, type ChoiceOption, type DeckCard } from '../../../../packages/swipe-model/src';
import { ui } from './swipe-deck.svelte';

export type ChoiceStep = { question: string; options: ChoiceOption[] };

export type Picked = { question: string; option: ChoiceOption };

type Flow = { steps: ChoiceStep[]; at: number; picked: Picked[]; done: (picked: Picked[]) => void };

export const choices = $state<{ flow: Flow | null }>({ flow: null });

const stepOf = (flow: Flow): ChoiceStep | null => flow.steps[flow.at] ?? null;

export const choiceCard = (): DeckCard | null => {
  const flow = choices.flow;
  const step = flow && stepOf(flow);
  if (!flow || !step) {
    return null;
  }

  return { id: `choice:${flow.at}`, kind: CardKind.Choice, agent: 'Feego', title: step.question, why: '', at: 0, groupKey: step.question, yesLabel: 'This one', preview: { kind: CardKind.Choice, question: step.question, options: choicesOf(step.options) }, members: [] };
};

export function startChoices(steps: ChoiceStep[], done: (picked: Picked[]) => void) {
  choices.flow = { steps, at: 0, picked: [], done };
  ui.open = true;
}

export function pickOption(optionId: string) {
  const flow = choices.flow;
  const step = flow && stepOf(flow);
  const option = step && keepPick(choicesOf(step.options), optionId);
  if (!flow || !step || !option) {
    return;
  }

  flow.picked.push({ question: step.question, option });
  flow.at += 1;
  if (stepOf(flow)) {
    return;
  }

  choices.flow = null;
  ui.open = false;
  flow.done(flow.picked);
}

export function closeChoices() {
  choices.flow = null;
  ui.open = false;
}

export const pickedRequest = (what: string, picked: Picked[]): string => `I want to make a new app: ${what}. I picked: ${picked.map((one) => `${one.question} ${one.option.label}`).join(', ')}.`;
