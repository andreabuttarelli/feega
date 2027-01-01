import { ItemKind, type Item } from '../transport/types';
import { allAnswered, type DirectTurn } from './direct';
import { CLOUD_AGENT, type Waiting } from './wake';

export const DIRECT_MAX_TURNS = 40;
export const DIRECT_MAX_CHARS = 60_000;

export type DirectCheck = {
  signedIn: boolean;
  cloud: boolean;
  chat: string | null;
  agent: string | null;
  files: number;
  context: string | null;
  photos: number;
  chips: number;
  open: boolean;
  waiting: Waiting[];
  loaded: boolean;
  items: Item[];
};

const isUnanswered = (item: Item, waiting: Waiting[]): boolean => {
  if (item.kind === ItemKind.Permission) {
    return true;
  }

  if (item.kind !== ItemKind.User) {
    return false;
  }

  const answered = new Set(waiting.filter((one) => one.reply !== undefined).map((one) => one.mid));

  return !item.mids?.some((mid) => answered.has(mid));
};

export const directAllowed = (check: DirectCheck): boolean => {
  if (!check.signedIn || !check.cloud || check.open) {
    return false;
  }

  if (check.files > 0 || check.context !== null || check.photos > 0 || check.chips > 0) {
    return false;
  }

  if (!allAnswered(check.waiting, check.chat)) {
    return false;
  }

  if (check.chat === null) {
    return true;
  }

  if (!check.loaded || (check.agent !== null && check.agent !== CLOUD_AGENT)) {
    return false;
  }

  const last = check.items.at(-1);

  return last !== undefined && !isUnanswered(last, check.waiting);
};

const pushTurn = (turns: DirectTurn[], next: DirectTurn): void => {
  if (next.content.trim() === '') {
    return;
  }

  const prev = turns.at(-1);
  if (prev && prev.role === next.role) {
    prev.content = `${prev.content}\n\n${next.content}`;

    return;
  }

  turns.push({ ...next });
};

const historyTurns = (items: Item[], waitingMids: Set<string>): DirectTurn[] => {
  const turns: DirectTurn[] = [];

  for (const item of items) {
    if (item.kind === ItemKind.User) {
      if (item.mids?.some((mid) => waitingMids.has(mid))) {
        continue;
      }

      pushTurn(turns, { role: 'user', content: item.text });
      continue;
    }

    if (item.kind === ItemKind.Agent) {
      pushTurn(turns, { role: 'assistant', content: item.text });
    }
  }

  return turns;
};

const trimTurns = (turns: DirectTurn[]): DirectTurn[] => {
  const kept: DirectTurn[] = [];
  let chars = 0;

  for (let index = turns.length - 1; index >= 0; index -= 1) {
    if (kept.length >= DIRECT_MAX_TURNS) {
      break;
    }

    const turn = turns[index];
    if (chars + turn.content.length > DIRECT_MAX_CHARS) {
      break;
    }

    chars += turn.content.length;
    kept.unshift(turn);
  }

  while (kept.length > 0 && kept[0].role !== 'user') {
    kept.shift();
  }

  return kept;
};

export const answeredAt = (items: Item[], index: number): boolean => {
  const after = items.slice(index + 1);
  const next = after.findIndex((item) => item.kind === ItemKind.User);

  return (next === -1 ? after : after.slice(0, next)).some((item) => item.kind === ItemKind.Agent);
};

export const directTurns = (history: Item[], waiting: Waiting[], text: string): DirectTurn[] => {
  const waitingMids = new Set(waiting.map((one) => one.mid));
  const turns = trimTurns(historyTurns(history, waitingMids));

  for (const one of waiting) {
    pushTurn(turns, { role: 'user', content: one.text });
    if (one.reply !== undefined) {
      pushTurn(turns, { role: 'assistant', content: one.reply });
    }
  }

  pushTurn(turns, { role: 'user', content: text });

  return turns;
};
