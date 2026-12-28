import { createHash } from 'node:crypto';
import type { FileChange } from '@feega/live-edit/files';
import { DiffLineKind, type DiffLine, type FileDiff } from '../../messages';
import { linesOf } from '../change-diff';
import { linkedPairs, type Edit } from './links';
import type { PartTitle } from './proposal';

export type ProposalPart = { id: string; title: string; files: FileDiff[]; added: number; removed: number; linked: string[] };

export type ProposalParts = { version: string; changes: ProposalPart[] };

export type PartChoice = { version: string; keep: string[] };

export type Kept = { ok: true; changes: FileChange[] } | { ok: false; reason: string };

const CONTEXT = 2;
const ID_PREFIX = 'c';
const MOVED = 'The proposal changed since you looked at it. Choose again.';
const NONE = 'Nothing is kept. Discard the proposal instead.';
const SPLIT = 'Some of these changes only work together. Keep or remove them as one.';

type Block = Edit & { from: number; to: number; line: number; lines: DiffLine[] };

const untilChanged = (lines: DiffLine[]) => {
  const end = lines.findIndex((line) => line.kind !== DiffLineKind.Context);

  return end < 0 ? lines : lines.slice(0, end);
};

const contextBefore = (lines: DiffLine[], at: number) => untilChanged(lines.slice(Math.max(0, at - CONTEXT), at).reverse()).reverse();

const contextAfter = (lines: DiffLine[], to: number) => untilChanged(lines.slice(to, to + CONTEXT));

function blocksOf({ path, before, after, encoding }: FileChange): Block[] {
  if (encoding || before === after) {
    return [];
  }
  const lines = linesOf(before, after);
  const blocks: Block[] = [];
  let line = 0;

  for (let at = 0; at < lines.length; at++) {
    if (lines[at].kind === DiffLineKind.Context) {
      line = lines[at].now!;
      continue;
    }
    let to = at;
    while (to < lines.length && lines[to].kind !== DiffLineKind.Context) {
      to++;
    }
    const own = lines.slice(at, to);
    const textsOf = (kind: DiffLineKind) => own.filter((one) => one.kind === kind).map((one) => one.text);
    blocks.push({ path, isNewFile: before === '', from: at, to, line: line + 1, lines: [...contextBefore(lines, at), ...own, ...contextAfter(lines, to)], added: textsOf(DiffLineKind.Added), removed: textsOf(DiffLineKind.Removed) });
    line += own.filter((one) => one.kind === DiffLineKind.Added).length;
    at = to - 1;
  }

  return blocks;
}

const covers = (block: Block, title: PartTitle) => title.file === block.path && title.line >= block.line && title.line < block.line + Math.max(1, block.added.length);

const fallback = (block: Block) => `${block.path.split('/').pop()}, line ${block.line}`;

type Piece = { title: string; blocks: number[] };

function piecesOf(blocks: Block[], titles: PartTitle[]): Piece[] {
  const named = new Map<string, Piece>();
  const pieces: Piece[] = [];

  blocks.forEach((block, at) => {
    const given = titles.find((title) => covers(block, title))?.title;
    const known = given ? named.get(given) : undefined;
    if (known) {
      known.blocks.push(at);

      return;
    }
    const piece = { title: given ?? fallback(block), blocks: [at] };
    given && named.set(given, piece);
    pieces.push(piece);
  });

  return pieces;
}

function groupsOf(size: number, pairs: [number, number][]): number[] {
  const parent = Array.from({ length: size }, (_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  pairs.forEach(([a, b]) => (parent[root(a)] = root(b)));

  return parent.map((_, i) => root(i));
}

const countOf = (blocks: Block[], side: 'added' | 'removed') => blocks.reduce((sum, block) => sum + block[side].length, 0);

function diffsOfBlocks(blocks: Block[]): FileDiff[] {
  const paths = [...new Set(blocks.map((block) => block.path))];

  return paths.map((path) => {
    const own = blocks.filter((block) => block.path === path);

    return { path, added: countOf(own, 'added'), removed: countOf(own, 'removed'), hunks: own.map((block) => ({ lines: block.lines })) };
  });
}

const versionOf = (blocks: Block[]) => createHash('sha1').update(JSON.stringify(blocks.map(({ path, from, added, removed }) => [path, from, added, removed]))).digest('hex');

function split(files: FileChange[], titles: PartTitle[]) {
  const blocks = files.flatMap(blocksOf);
  const pieces = piecesOf(blocks, titles);
  const pieceAt = (block: number) => pieces.findIndex((piece) => piece.blocks.includes(block));
  const groups = groupsOf(pieces.length, linkedPairs(blocks).map(([a, b]) => [pieceAt(a), pieceAt(b)]));

  return { blocks, pieces, groups };
}

const idOf = (at: number) => `${ID_PREFIX}${at + 1}`;

export function proposalParts(files: FileChange[], titles: PartTitle[] = []): ProposalParts {
  const { blocks, pieces, groups } = split(files, titles);
  const changes = pieces.map((piece, at) => {
    const own = piece.blocks.map((i) => blocks[i]);
    const linked = groups.flatMap((group, other) => (other !== at && group === groups[at] ? [idOf(other)] : []));

    return { id: idOf(at), title: piece.title, files: diffsOfBlocks(own), added: countOf(own, 'added'), removed: countOf(own, 'removed'), linked };
  });

  return { version: versionOf(blocks), changes };
}

function composed(file: FileChange, dropped: Block[]): string {
  const gone = (at: number) => dropped.some((block) => at >= block.from && at < block.to);
  const stays = (line: DiffLine, at: number) => (line.kind === DiffLineKind.Added ? !gone(at) : line.kind === DiffLineKind.Context || gone(at));

  return linesOf(file.before, file.after)
    .filter(stays)
    .map((line) => line.text)
    .join('\n');
}

export function keptChanges(files: FileChange[], choice: PartChoice, titles: PartTitle[] = []): Kept {
  const { blocks, pieces, groups } = split(files, titles);
  if (choice.version !== versionOf(blocks)) {
    return { ok: false, reason: MOVED };
  }
  const kept = pieces.map((_, at) => choice.keep.includes(idOf(at)));
  if (kept.some((is, at) => kept.some((other, i) => groups[i] === groups[at] && other !== is))) {
    return { ok: false, reason: SPLIT };
  }
  if (!kept.some(Boolean)) {
    return { ok: false, reason: NONE };
  }
  const dropped = pieces.flatMap((piece, at) => (kept[at] ? [] : piece.blocks.map((i) => blocks[i])));
  const changes = files.map((file) => ({ ...file, after: composed(file, dropped.filter((block) => block.path === file.path)) }));

  return { ok: true, changes: changes.filter((file) => file.before !== file.after) };
}
