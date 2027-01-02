import { ItemKind, type Item } from '../transport/types';
import { allAnswered, type DirectBlock, type DirectTurn } from './direct';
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

  if (check.files > 0 || check.context !== null || check.chips > 0) {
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

const contentChars = (turn: DirectTurn): number =>
  typeof turn.content === 'string' ? turn.content.length : turn.content.reduce((sum, block) => sum + (block.type === 'text' ? block.text.length : 0), 0);

const blankTurn = (turn: DirectTurn): boolean => {
  if (typeof turn.content === 'string') {
    return turn.content.trim() === '';
  }

  return turn.content.every((block) => block.type === 'text' && block.text.trim() === '');
};

const asBlocks = (content: DirectTurn['content']): DirectBlock[] => (typeof content === 'string' ? [{ type: 'text', text: content }] : [...content]);

const merged = (prev: DirectTurn, next: DirectTurn): DirectTurn['content'] => {
  if (typeof prev.content === 'string' && typeof next.content === 'string') {
    return `${prev.content}\n\n${next.content}`;
  }

  return [...asBlocks(prev.content), { type: 'text', text: '\n\n' }, ...asBlocks(next.content)];
};

const userContent = (text: string, pictures: readonly string[] = []): DirectTurn['content'] => {
  if (pictures.length === 0) {
    return text;
  }

  const blocks: DirectBlock[] = [];
  if (text.trim() !== '') {
    blocks.push({ type: 'text', text });
  }
  for (const id of pictures) {
    blocks.push({ type: 'image', id });
  }

  return blocks;
};

const pushTurn = (turns: DirectTurn[], next: DirectTurn): void => {
  if (blankTurn(next)) {
    return;
  }

  const prev = turns.at(-1);
  if (prev && prev.role === next.role) {
    prev.content = merged(prev, next);

    return;
  }

  turns.push({ ...next, ...(Array.isArray(next.content) && { content: [...next.content] }) });
};

const cloudIdsOf = (item: Item): string[] =>
  item.kind !== ItemKind.User ? [] : (item.images ?? []).flatMap((image) => ('cloudId' in image ? [image.cloudId] : []));

const historyTurns = (items: Item[], waitingMids: Set<string>): DirectTurn[] => {
  const turns: DirectTurn[] = [];

  for (const item of items) {
    if (item.kind === ItemKind.User) {
      if (item.mids?.some((mid) => waitingMids.has(mid))) {
        continue;
      }

      pushTurn(turns, { role: 'user', content: userContent(item.text, cloudIdsOf(item)) });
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
    const size = contentChars(turn);
    if (chars + size > DIRECT_MAX_CHARS) {
      break;
    }

    chars += size;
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

export const directTurns = (history: Item[], waiting: Waiting[], text: string, pictures: readonly string[] = []): DirectTurn[] => {
  const waitingMids = new Set(waiting.map((one) => one.mid));
  const turns = trimTurns(historyTurns(history, waitingMids));

  for (const one of waiting) {
    pushTurn(turns, { role: 'user', content: userContent(one.text, one.pictures) });
    if (one.reply !== undefined) {
      pushTurn(turns, { role: 'assistant', content: one.reply });
    }
  }

  pushTurn(turns, { role: 'user', content: userContent(text, pictures) });

  return turns;
};
