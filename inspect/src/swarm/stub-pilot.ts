import { Severity, Screen } from '../webview/swarm-scenario';
import { ActionKind, Role, type Element, type Move, type Pilot, type Say, type Turn } from './types';

const SCROLL_DY = 600;
const MIN_TAP_PX = 32;
const MIN_SCORE = 1;
const SUMMARY_CHARS = 90;
const ERROR_TEXT = /went wrong|error|invalid|try again|failed|could not|not valid/i;

const GOAL_WORDS: { goal: RegExp; words: string[] }[] = [
  { goal: /sign ?up|register|join|create (an )?account|onboard/i, words: ['sign up', 'signup', 'register', 'start free', 'create account', 'get started', 'join'] },
  { goal: /contact|reach|message|support/i, words: ['contact', 'say hello', 'message', 'support'] },
  { goal: /price|pricing|cost|plan/i, words: ['pricing', 'price', 'plans', 'plan'] }
];

const SUBMIT_WORDS = ['create', 'sign up', 'send', 'submit', 'continue', 'start', 'register', 'save', 'next'];

const FAKE_BY_HINT: [RegExp, string][] = [
  [/e-?mail/i, 'test@example.com'],
  [/pass/i, 'test-password-123'],
  [/name/i, 'Test Persona'],
  [/phone|tel/i, '555 0100'],
  [/message|comment|note/i, 'Hello, this is a test message.']
];

const FALLBACK_TEXT = 'test';

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

function wantedWords(goal: string): string[] {
  const row = GOAL_WORDS.find((one) => one.goal.test(goal));

  return row ? row.words : goal.toLowerCase().split(/\W+/).filter((word) => word.length > 3);
}

function scoreOf(element: Element, words: string[]): number {
  const label = squash(`${element.text} ${element.href ?? ''}`);

  return words.reduce((sum, word) => sum + (label.includes(squash(word)) ? 1 : 0), 0);
}

const best = (elements: Element[], words: string[], role: Role[]) =>
  elements
    .filter((element) => role.includes(element.role))
    .map((element) => ({ element, score: scoreOf(element, words) }))
    .filter(({ score }) => score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)[0]?.element ?? null;

const fakeFor = (element: Element): string => FAKE_BY_HINT.find(([hint]) => hint.test(`${element.text} ${element.type ?? ''}`))?.[1] ?? FALLBACK_TEXT;

type Memory = { clicked: Set<string>; filled: Set<string>; submitted: boolean; scrolled: Set<string> };

export function stubPilot(): Pilot {
  const memory = new Map<string, Memory>();
  const of = (id: string): Memory => memory.get(id) ?? (memory.set(id, { clicked: new Set(), filled: new Set(), submitted: false, scrolled: new Set() }), memory.get(id)!);

  async function afterSubmit(turn: Turn, say: Say): Promise<Move> {
    const error = ERROR_TEXT.exec(turn.text);
    if (!error) {
      return { kind: ActionKind.Done, success: true, summary: `Finished: ${turn.persona.goal} (on ${turn.url})` };
    }
    const shown = turn.text.split('\n').find((line) => ERROR_TEXT.test(line))?.trim().slice(0, SUMMARY_CHARS) ?? error[0];
    await say(`The page showed an error after the form was sent: ${shown}`, Severity.Blocker);

    return { kind: ActionKind.Done, success: false, summary: shown };
  }

  async function click(turn: Turn, element: Element, say: Say): Promise<Move> {
    const mine = of(turn.persona.id);
    mine.clicked.add(`${turn.url}|${element.ref}|${element.text}`);
    if (turn.persona.screen === Screen.Phone && element.rect.h < MIN_TAP_PX) {
      await say(`"${element.text}" is small to tap on a phone`, Severity.Friction);
    }

    return { kind: ActionKind.Click, ref: element.ref };
  }

  return {
    async decide(turn, say) {
      const mine = of(turn.persona.id);
      if (mine.submitted) {
        return afterSubmit(turn, say);
      }
      const empty = turn.elements.find((element) => element.role === Role.Input && !mine.filled.has(`${turn.url}|${element.ref}`));
      if (empty) {
        mine.filled.add(`${turn.url}|${empty.ref}`);

        return { kind: ActionKind.Type, ref: empty.ref, text: fakeFor(empty) };
      }
      const inputs = turn.elements.some((element) => element.role === Role.Input);
      const submit = inputs ? best(turn.elements, SUBMIT_WORDS, [Role.Button]) : null;
      if (submit) {
        mine.submitted = true;

        return click(turn, submit, say);
      }
      const fresh = turn.elements.filter((element) => !mine.clicked.has(`${turn.url}|${element.ref}|${element.text}`));
      const target = best(fresh, wantedWords(turn.persona.goal), [Role.Link, Role.Button]);
      if (target) {
        return click(turn, target, say);
      }
      if (!mine.scrolled.has(turn.url)) {
        mine.scrolled.add(turn.url);

        return { kind: ActionKind.Scroll, dy: SCROLL_DY };
      }
      const summary = `Could not find a way to ${turn.persona.goal}`;
      await say(summary, Severity.Blocker);

      return { kind: ActionKind.Done, success: false, summary };
    }
  };
}
