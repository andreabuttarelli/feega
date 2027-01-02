import { CardKind } from './kind-rules';

export type FieldChange = { label: string; before: string; after: string };

export type PreviewDiff = { path: string; added: number; removed: number; hunks: { lines: { kind: string; old: number | null; now: number | null; text: string }[] }[]; truncated?: boolean };

export type Brief = { asks: string; onYes: string; consequences: string; details: string };

export type PageBox = { x: number; y: number; w: number; h: number };

export const MAX_CHOICES = 5;

export type ChoiceOption = { id: string; label: string; picture?: string; page?: string; route?: string };

export const choicesOf = (options: ChoiceOption[]): ChoiceOption[] => options.slice(0, MAX_CHOICES);

export const keepPick = (options: ChoiceOption[], pickedId: string): ChoiceOption | null => options.find((option) => option.id === pickedId) ?? null;

export type Preview =
  | { kind: CardKind.PageChange; route: string; routes: string[]; files: number; sees?: string; brief?: Brief }
  | { kind: CardKind.ContentChange; entry: string; fields: FieldChange[]; brief?: Brief }
  | { kind: CardKind.AgentWork; summary: string; pages: string[]; files: number; checks: { passed: number; total: number } | null; diffs?: PreviewDiff[] }
  | { kind: CardKind.Problem; screen: string; broke: string; fix: string; route?: string; box?: PageBox }
  | { kind: CardKind.Offer; summary: string; findings: string[]; routes?: string[]; body?: string; answers?: string[] }
  | { kind: CardKind.Choice; question: string; options: ChoiceOption[] }
  | { kind: CardKind.Outside; app: string; to: string; subject: string; body: string };

export type SwipeCard = {
  id: string;
  kind: CardKind;
  agent: string;
  title: string;
  why: string;
  at: number;
  groupKey: string;
  yesLabel: string;
  preview: Preview;
  chat?: string;
};

export type DeckCard = SwipeCard & { members: string[] };

export const single = (card: SwipeCard): DeckCard => ({ ...card, members: [card.id] });
