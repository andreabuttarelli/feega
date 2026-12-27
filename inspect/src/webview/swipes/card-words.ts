import { CardKind, type DeckCard } from '../../../../packages/swipe-model/src';
import type { ProposalShape } from '../../host/proposals/overview';
import { lowerTitle } from './swipe-words';

export enum Shape {
  Change = 'change',
  Problem = 'problem',
  Question = 'question',
  Message = 'message'
}

type Presentation = { shape: Shape; yes: (card: DeckCard) => string };

export const PRESENTATION: Record<CardKind, Presentation> = {
  [CardKind.PageChange]: { shape: Shape.Change, yes: () => 'bring it into your code' },
  [CardKind.ContentChange]: { shape: Shape.Change, yes: () => 'bring it into your code' },
  [CardKind.AgentWork]: { shape: Shape.Change, yes: () => 'bring it into your code' },
  [CardKind.Problem]: { shape: Shape.Problem, yes: () => 'fix it' },
  [CardKind.Offer]: { shape: Shape.Question, yes: (card) => card.yesLabel.toLowerCase() },
  [CardKind.Choice]: { shape: Shape.Message, yes: () => 'this one' },
  [CardKind.Outside]: { shape: Shape.Message, yes: (card) => card.yesLabel.toLowerCase() }
};

export type Words = { shape: Shape; title: string; line: string; yes: string; findings: string[] };

const HOME = '/';
const COST = /[,.]?\s*(about|around|roughly)\s+[\d.,]+\s*k?\s*tokens\.?/gi;
const FOUND = /^found (\d+) things? on (\S+?):\s*(.*?)[.?]?\s*(fix it\??)?$/i;
const ERROR_WORD = /error|crash|broke|fail/i;
const NOTHING_NOTICED = 'Something on this page may not work as it should.';
const PROBLEM_LINES: Record<string, string> = { 'uncaught error': 'Part of the page may not show up, or a button may do nothing.' };

export const pageName = (route: string): string => {
  const clean = route.split('?')[0].replace(/\/$/, '');
  if (clean === '' || clean === HOME) {
    return 'the home page';
  }

  return `the ${clean.split('/').filter(Boolean).join(' ')} page`;
};

export const withoutCost = (text: string): string => text.replace(COST, '').trim();

const routeOfProblem = (card: DeckCard): string | null => {
  if (card.preview.kind !== CardKind.Problem) {
    return null;
  }

  return card.preview.route ?? (card.preview.screen.startsWith('/') ? card.preview.screen : null);
};

const countWords = (count: number, found: string): string => (ERROR_WORD.test(found) ? (count === 1 ? 'has an error' : `has ${count} errors`) : count === 1 ? 'has something to look at' : `has ${count} things to look at`);

const changeLine = (card: DeckCard): string => {
  const preview = card.preview;
  if (preview.kind === CardKind.PageChange) {
    return preview.sees ?? `Looks different on ${pageName(preview.route)}.`;
  }

  return preview.kind === CardKind.AgentWork ? preview.summary : 'Changes what your visitors read.';
};

const problemWords = (card: DeckCard): Pick<Words, 'title' | 'line'> => {
  const route = routeOfProblem(card);
  const broke = card.preview.kind === CardKind.Problem ? card.preview.broke : '';
  const title = route ? `${pageName(route)} ${ERROR_WORD.test(broke || card.title) ? 'has an error' : 'has a problem'}` : lowerTitle(card.title);

  return { title, line: PROBLEM_LINES[broke.toLowerCase()] ?? (broke && broke !== card.title ? broke : NOTHING_NOTICED) };
};

const FIX_IT = 'fix it';

const questionWords = (card: DeckCard): Pick<Words, 'shape' | 'yes' | 'title' | 'line' | 'findings'> => {
  const text = withoutCost(card.preview.kind === CardKind.Offer ? card.preview.summary || card.title : card.title);
  const found = FOUND.exec(text);
  const findings = card.preview.kind === CardKind.Offer ? [...new Set(card.preview.findings.map(withoutCost))] : [];
  if (!found) {
    return { shape: Shape.Question, yes: card.yesLabel.toLowerCase(), title: lowerTitle(text), line: '', findings };
  }

  return { shape: Shape.Problem, yes: FIX_IT, title: `${pageName(found[2])} ${countWords(Number(found[1]), found[3])}`, line: PROBLEM_LINES[found[3].toLowerCase()] ?? 'Do you want Feego to fix it?', findings: [] };
};

export function wordsOf(card: DeckCard, shape?: ProposalShape): Words {
  const { shape: kind, yes } = PRESENTATION[card.kind];
  const base = { shape: kind, yes: yes(card) };

  if (kind === Shape.Problem) {
    return { ...base, ...problemWords(card), findings: [] };
  }
  if (kind === Shape.Question) {
    return { ...questionWords(card) };
  }
  if (kind === Shape.Change) {
    return { ...base, title: lowerTitle(card.title), line: changeLine(card), findings: [] };
  }

  return { ...base, title: lowerTitle(card.title), line: card.why, findings: [] };
}
