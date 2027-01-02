import type { DirectBlock, DirectTurn } from '../../../../packages/direct-answer/src';
import { MAX_PICTURES } from '../cloud-chats/picture';

export const MIN_TURNS = 1;
export const MAX_TURNS = 40;
export const MAX_CHARS = 60_000;
export const MAX_BLOCKS = 20;
export const MAX_ASK_BYTES = 256 * 1024;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TEXT_KEYS = ['type', 'text'];
const IMAGE_KEYS = ['type', 'id'];

const exactKeys = (value: object, wanted: string[]): boolean => {
  const keys = Object.keys(value);

  return keys.length === wanted.length && keys.every((key) => wanted.includes(key));
};

const textBlock = (value: unknown): { text: number } | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !exactKeys(value, TEXT_KEYS)) {
    return null;
  }
  const block = value as { type?: unknown; text?: unknown };

  return block.type === 'text' && typeof block.text === 'string' ? { text: block.text.length } : null;
};

const imageBlock = (value: unknown): boolean => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !exactKeys(value, IMAGE_KEYS)) {
    return false;
  }
  const block = value as { type?: unknown; id?: unknown };

  return block.type === 'image' && typeof block.id === 'string' && UUID_PATTERN.test(block.id);
};

type ParsedContent = { content: DirectTurn['content']; chars: number } | null;

function parseBlocks(blocks: unknown): ParsedContent {
  if (!Array.isArray(blocks) || blocks.length === 0 || blocks.length > MAX_BLOCKS) {
    return null;
  }
  let chars = 0;
  let images = 0;
  const seen = new Set<string>();
  const kept: DirectBlock[] = [];

  for (const value of blocks) {
    if (value && typeof value === 'object' && (value as { type?: unknown }).type === 'text') {
      const text = textBlock(value);
      if (!text) {
        return null;
      }
      chars += text.text;
      kept.push(value as Extract<DirectBlock, { type: 'text' }>);
      continue;
    }
    if (!imageBlock(value)) {
      return null;
    }
    const id = (value as { id: string }).id;
    images += 1;
    if (images > MAX_PICTURES || seen.has(id)) {
      return null;
    }
    seen.add(id);
    kept.push({ type: 'image', id });
  }

  return { content: kept, chars };
}

function parseTurn(item: unknown): ParsedContent {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return null;
  }
  const keys = Object.keys(item);
  if (keys.some((key) => key !== 'role' && key !== 'content')) {
    return null;
  }
  const { role, content } = item as { role?: unknown; content?: unknown };
  if (role !== 'user' && role !== 'assistant') {
    return null;
  }
  if (typeof content === 'string') {
    return { content, chars: content.length };
  }
  if (role !== 'user') {
    return null;
  }

  return parseBlocks(content);
}

export function validTurns(value: unknown): DirectTurn[] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const raw = (value as { turns?: unknown }).turns;
  if (!Array.isArray(raw) || raw.length < MIN_TURNS || raw.length > MAX_TURNS) {
    return null;
  }

  const turns: DirectTurn[] = [];
  let chars = 0;

  for (const item of raw) {
    const parsed = parseTurn(item);
    if (!parsed) {
      return null;
    }
    chars += parsed.chars;
    if (chars > MAX_CHARS) {
      return null;
    }
    turns.push({ role: (item as { role: 'user' | 'assistant' }).role, content: parsed.content });
  }

  if (turns[0].role !== 'user' || turns[turns.length - 1].role !== 'user') {
    return null;
  }

  return turns;
}

export function hasPictureRefs(turns: readonly DirectTurn[]): boolean {
  return turns.some((turn) => Array.isArray(turn.content) && turn.content.some((block) => block.type === 'image' && 'id' in block));
}

export function pictureIdsOf(turns: readonly DirectTurn[]): string[] {
  const ids: string[] = [];
  for (const turn of turns) {
    if (!Array.isArray(turn.content)) {
      continue;
    }
    for (const block of turn.content) {
      if (block.type === 'image' && 'id' in block) {
        ids.push(block.id);
      }
    }
  }

  return [...new Set(ids)];
}
