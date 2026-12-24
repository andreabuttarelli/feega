import { CardKind, choicesOf, keepPick, type ChoiceOption, type DeckCard } from '../../../../packages/swipe-model/src';
import { RequestKind, type LookRequest } from '../../../../packages/home-ui/src/new-project/model';
import { ui } from './swipe-deck.svelte';

export type ChoiceStep = { question: string; options: ChoiceOption[] };

export type Picked = { question: string; option: ChoiceOption };

export type NextStep = (picked: Picked[]) => Promise<ChoiceStep | null>;

type Flow = { step: ChoiceStep; at: number; picked: Picked[]; next: NextStep; done: (picked: Picked[]) => void };

export const choices = $state<{ flow: Flow | null }>({ flow: null });

export const choiceCard = (): DeckCard | null => {
  const flow = choices.flow;
  if (!flow) {
    return null;
  }

  const { question, options } = flow.step;

  return { id: `choice:${flow.at}`, kind: CardKind.Choice, agent: 'Feego', title: question, why: '', at: 0, groupKey: question, yesLabel: 'This one', preview: { kind: CardKind.Choice, question, options: choicesOf(options) }, members: [] };
};

export function startChoices(first: ChoiceStep, next: NextStep, done: (picked: Picked[]) => void) {
  choices.flow = { step: first, at: 0, picked: [], next, done };
  ui.open = true;
}

export async function pickOption(optionId: string) {
  const flow = choices.flow;
  const option = flow && keepPick(choicesOf(flow.step.options), optionId);
  if (!flow || !option) {
    return;
  }

  flow.picked.push({ question: flow.step.question, option });
  const step = await flow.next(flow.picked);
  if (step) {
    flow.step = step;
    flow.at += 1;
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

export const briefOf = (what: string, picked: Picked[]): LookRequest => ({ kind: RequestKind.Site, text: `${what}. ${picked.map((one) => `${one.question} ${one.option.label}`).join(', ')}.` });

export const pickedRequest = (what: string, picked: Picked[]): string => `I want to make a new app: ${briefOf(what, picked).text}`;
