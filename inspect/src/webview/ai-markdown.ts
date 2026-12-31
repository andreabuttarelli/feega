import { FOLD_LINES, langOf } from './code-lang';
import { FileKind, fileKindOf } from '../file-kind';
import { fileChip, pathChip, pathsProsed } from './file-chip';
import { parsePreviewFile } from '../agents/preview';
import { CHAT_LINK, linkChip, refChip } from './chat-links';
import { codeToken, proseTokens, safeToken, type RefFact } from '../git-ref';
import { codeRef, linkRef, proseRefs, type FileRef } from './file-ref';

export type FileLookup = (path: string) => string | null | undefined;

export type RefLookup = (token: string) => RefFact | null | undefined;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const FENCE_OPEN = /^```/;
const MEDIA = /!\[([^\]]*)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g;
const VIDEO_EXT = /\.(mp4|webm|mov|ogg)$/i;
const LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
const BULLET = /^\s*[-*+] (.*)$/;
const NUMBERED = /^\s*\d+[.)] (.*)$/;
const HEADING = /^(#{1,6}) (.*)$/;
const RULE = /^(-{3,}|\*{3,}|_{3,})$/;
const QUOTE = /^> ?(.*)$/;
const SEPARATOR_CELL = /^:?-+:?$/;
const HEADING_SHIFT = 2;
const MAX_HEADING = 6;
const FILE_LINK = /(!?)\[([^\]]*)\]\(([^\s)]+)\)/g;
const CODE_SPAN = /`([^`]+)`/g;
const CODE_SLOT = /\u0000(\d+)\u0000/g;
const PROTECTED = /\[[^\]]*\]\([^)\s]*\)|https?:\/\/[^\s)]+|\u0000\d+\u0000/g;

enum Align {
  Left = 'left',
  Center = 'center',
  Right = 'right'
}

const escaped = (text: string): string => text.replace(/[&<>"]/g, (c) => ESCAPES[c]);

const OWN_MEDIA = /^(?:\/(?![\\/])|https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/)/i;
const PICTURE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>';
const allowedMedia = new Set<string>();

const askedMedia = (alt: string, url: string): string => {
  if (!URL.canParse(url)) {
    return alt;
  }
  const what = VIDEO_EXT.test(url.split(/[?#]/, 1)[0]) ? 'video' : 'image';

  return `<button type="button" class="remote-media" data-remote="${url}" data-alt="${alt}" title="${url}">${PICTURE_ICON}<span class="remote-act">show ${what}</span><span class="remote-host">${escaped(new URL(url).host)}</span></button>`;
};

const media = (_: string, alt: string, url: string): string => {
  if (!OWN_MEDIA.test(url) && !allowedMedia.has(url)) {
    return askedMedia(alt, url);
  }
  const path = url.split(/[?#]/, 1)[0];
  if (VIDEO_EXT.test(path)) {
    return `<video src="${url}" controls playsinline preload="metadata" aria-label="${alt}"></video>`;
  }

  return `<img src="${url}" alt="${alt}" loading="lazy">`;
};

export const shownMedia = (url: string, alt: string): string => {
  allowedMedia.add(escaped(url));

  return media(url, escaped(alt), escaped(url));
};

let files: FileLookup | undefined;
let refs: RefLookup | undefined;

const refChipOf = (token: string | null): string | null => {
  const fact = token !== null && safeToken(token) !== null ? refs?.(token) : null;

  return token !== null && fact ? refChip(token, fact) : null;
};

const refsIn = (text: string, slot: (html: string) => string): string => {
  let out = '';
  let at = 0;
  for (const { token, start, end } of proseTokens(text)) {
    const chip = refChipOf(token);
    if (!chip) {
      continue;
    }
    out += text.slice(at, start) + slot(chip);
    at = end;
  }

  return out + text.slice(at);
};

const refsProsed = (text: string, slot: (html: string) => string): string => {
  if (!refs) {
    return text;
  }
  let out = '';
  let at = 0;
  for (const kept of text.matchAll(PROTECTED)) {
    out += refsIn(text.slice(at, kept.index), slot) + kept[0];
    at = kept.index! + kept[0].length;
  }

  return out + refsIn(text.slice(at), slot);
};

const HIDDEN_CHIP = '<span hidden></span>';

const chipOf = (ref: FileRef | null): string | null => {
  const resolved = ref && files?.(ref.path);

  if (typeof resolved === 'string' && parsePreviewFile(resolved)) {
    return HIDDEN_CHIP;
  }

  return ref && typeof resolved === 'string' ? fileChip(resolved, ref) : null;
};

const fileLinked = (text: string, slot: (html: string) => string): string =>
  text.replace(FILE_LINK, (whole, bang: string, label: string, target: string) => {
    const ref = linkRef(target);
    if (!files || !ref || (bang && fileKindOf(ref.path) === FileKind.Other)) {
      return whole;
    }
    const chip = chipOf(ref);

    return chip ? slot(chip) : label;
  });

const prosed = (text: string, slot: (html: string) => string): string => {
  let out = '';
  let at = 0;
  for (const { ref, start, end } of files ? proseRefs(text) : []) {
    const chip = chipOf(ref);
    if (!chip) {
      continue;
    }
    out += text.slice(at, start) + slot(chip);
    at = end;
  }

  return out + text.slice(at);
};

const inline = (text: string): string => {
  const slots: string[] = [];
  const slot = (html: string): string => `\u0000${slots.push(html) - 1}\u0000`;
  const spaced = escaped(text).replace(CODE_SPAN, (_, code: string) => slot(chipOf(codeRef(code)) ?? refChipOf(codeToken(code)) ?? pathChip(code) ?? `<code>${code}</code>`));
  const boarded = spaced.replace(CHAT_LINK, (whole, label: string, kind: string, path: string) => {
    const chip = linkChip(label, kind, path);

    return chip ? slot(chip) : whole;
  });
  const withFiles = refsProsed(pathsProsed(prosed(fileLinked(boarded, slot), slot), slot), slot);

  return withFiles
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(MEDIA, media)
    .replace(LINK, '<a href="$2" target="_blank" rel="noreferrer noopener">$1</a>')
    .replace(CODE_SLOT, (_, at: string) => slots[Number(at)]);
};

const plain = (text: string): string => {
  const held = refs;
  refs = undefined;
  try {
    return inline(text);
  } finally {
    refs = held;
  }
};

const cellsOf = (line: string): string[] => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());

const isSeparator = (line: string | undefined): boolean => {
  if (line === undefined || !line.includes('-')) {
    return false;
  }
  const cells = cellsOf(line);

  return cells.every((cell) => SEPARATOR_CELL.test(cell));
};

const alignOf = (cell: string): Align => {
  if (cell.startsWith(':') && cell.endsWith(':')) {
    return Align.Center;
  }

  return cell.endsWith(':') ? Align.Right : Align.Left;
};

const startsTable = (lines: string[], at: number): boolean => lines[at].includes('|') && isSeparator(lines[at + 1]) && cellsOf(lines[at]).length === cellsOf(lines[at + 1]).length;

const cell = (tag: 'th' | 'td', text: string, align: Align): string => `<${tag}${align === Align.Left ? '' : ` style="text-align:${align}"`}>${inline(text)}</${tag}>`;

const table = (lines: string[]): string => {
  const [head, separator, ...rows] = lines;
  const aligns = cellsOf(separator).map(alignOf);
  const row = (tag: 'th' | 'td', line: string) => `<tr>${aligns.map((align, at) => cell(tag, cellsOf(line)[at] ?? '', align)).join('')}</tr>`;

  return `<div class="table-wrap"><table><thead>${row('th', head)}</thead><tbody>${rows.map((line) => row('td', line)).join('')}</tbody></table></div>`;
};

const code = (lines: string[], fenceInfo: string, closed: boolean): string => {
  const lang = langOf(fenceInfo);
  const attributes = [lang ? ` data-lang="${lang}"` : '', closed ? '' : ' data-open', lines.length > FOLD_LINES ? ' data-folded' : ''].join('');
  const name = lang ? `<span class="lang">${lang}</span>` : '';
  const unfold = lines.length > FOLD_LINES ? `<button type="button" class="fold" data-fold>Show all ${lines.length} lines</button>` : '';

  return `<div class="code"${attributes}>${name}<button type="button" class="copy" data-copy>Copy</button><pre><code>${escaped(lines.join('\n'))}</code></pre>${unfold}</div>`;
};

const fenced = (lines: string[], at: number): { html: string; next: number } => {
  const body: string[] = [];
  let next = at + 1;
  while (next < lines.length && !FENCE_OPEN.test(lines[next])) {
    body.push(lines[next++]);
  }
  const closed = next < lines.length;

  return { html: code(body, lines[at].replace(FENCE_OPEN, ''), closed), next: next + 1 };
};

const startsBlock = (lines: string[], at: number): boolean => {
  const line = lines[at];

  return !line.trim() || FENCE_OPEN.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || BULLET.test(line) || NUMBERED.test(line) || startsTable(lines, at);
};

const list = (lines: string[], at: number, pattern: RegExp, tag: 'ul' | 'ol'): [string, number] => {
  const items: string[] = [];
  let next = at;
  while (next < lines.length && pattern.test(lines[next])) {
    items.push(`<li>${inline(lines[next].match(pattern)![1])}</li>`);
    next++;
  }

  return [`<${tag}>${items.join('')}</${tag}>`, next];
};

const blocks = (lines: string[]): string => {
  const out: string[] = [];
  let at = 0;
  while (at < lines.length) {
    const line = lines[at];
    if (!line.trim()) {
      at++;
    } else if (FENCE_OPEN.test(line)) {
      const block = fenced(lines, at);
      out.push(block.html);
      at = block.next;
    } else if (HEADING.test(line)) {
      const [, marks, text] = line.match(HEADING)!;
      const level = Math.min(marks.length + HEADING_SHIFT, MAX_HEADING);
      out.push(`<h${level}>${plain(text)}</h${level}>`);
      at++;
    } else if (RULE.test(line)) {
      out.push('<hr>');
      at++;
    } else if (QUOTE.test(line)) {
      const quoted: string[] = [];
      while (at < lines.length && QUOTE.test(lines[at])) {
        quoted.push(lines[at++].match(QUOTE)![1]);
      }
      out.push(`<blockquote>${blocks(quoted)}</blockquote>`);
    } else if (BULLET.test(line)) {
      const [html, next] = list(lines, at, BULLET, 'ul');
      out.push(html);
      at = next;
    } else if (NUMBERED.test(line)) {
      const [html, next] = list(lines, at, NUMBERED, 'ol');
      out.push(html);
      at = next;
    } else if (startsTable(lines, at)) {
      const rows = [lines[at], lines[at + 1]];
      at += 2;
      while (at < lines.length && lines[at].includes('|') && lines[at].trim()) {
        rows.push(lines[at++]);
      }
      out.push(table(rows));
    } else {
      const paragraph = [line];
      at++;
      while (at < lines.length && !startsBlock(lines, at)) {
        paragraph.push(lines[at++]);
      }
      out.push(`<p>${paragraph.map(inline).join('<br>')}</p>`);
    }
  }

  return out.join('');
};

export const markdown = (text: string, lookup?: FileLookup, known?: RefLookup): string => {
  files = lookup;
  refs = known;
  try {
    return blocks(text.split('\n'));
  } finally {
    files = undefined;
    refs = undefined;
  }
};

const splitBlocks = (lines: string[]): { finished: string[][]; live: string[] } => {
  const finished: string[][] = [];
  let current: string[] = [];
  let inFence = false;
  for (const [at, line] of lines.entries()) {
    inFence = FENCE_OPEN.test(line) ? !inFence : inFence;
    const endsBlock = !inFence && !line.trim() && at < lines.length - 1;
    if (!endsBlock) {
      current.push(line);
      continue;
    }
    if (current.length) {
      finished.push(current);
    }
    current = [];
  }

  return { finished, live: current };
};

export type MarkdownParts = { stable: string[]; tail: string };

export const markdownParts = (text: string, lookup?: FileLookup, known?: RefLookup): MarkdownParts => {
  files = lookup;
  refs = known;
  try {
    const { finished, live } = splitBlocks(text.split('\n'));

    return { stable: finished.map(blocks), tail: blocks(live) };
  } finally {
    files = undefined;
    refs = undefined;
  }
};

const userProse = (text: string): string => {
  const slots: string[] = [];
  const slot = (html: string): string => `\u0000${slots.push(html) - 1}\u0000`;
  const spaced = escaped(text).replace(CODE_SPAN, (whole, code: string) => {
    const chip = refChipOf(codeToken(code));

    return chip ? slot(chip) : whole;
  });

  return refsProsed(spaced, slot).replace(CODE_SLOT, (_, at: string) => slots[Number(at)]);
};

const userBlocks = (text: string): string => {
  const lines = text.split('\n');
  const out: string[] = [];
  let prose: string[] = [];
  let at = 0;
  const flush = () => {
    if (prose.length) {
      out.push(userProse(prose.join('\n')));
    }
    prose = [];
  };
  while (at < lines.length) {
    if (!FENCE_OPEN.test(lines[at])) {
      prose.push(lines[at++]);
      continue;
    }
    flush();
    const block = fenced(lines, at);
    out.push(block.html);
    at = block.next;
  }
  flush();

  return out.join('');
};

export const userHtml = (text: string, known?: RefLookup): string => {
  refs = known;
  try {
    return userBlocks(text);
  } finally {
    refs = undefined;
  }
};

export type ArtifactRef ={ path: string; kind: FileKind };

export function messageArtifacts(text: string, lookup: FileLookup): ArtifactRef[] {
  const found = new Map<string, ArtifactRef>();
  markdown(text, (path) => {
    const resolved = lookup(path);
    const kind = typeof resolved === 'string' ? fileKindOf(resolved) : FileKind.Other;
    if (typeof resolved === 'string' && kind !== FileKind.Other && kind !== FileKind.Pdf) {
      found.set(resolved, { path: resolved, kind });
    }

    return resolved;
  });

  return [...found.values()];
}

export const messageImages = (text: string, lookup: FileLookup): string[] => messageArtifacts(text, lookup).filter(({ kind }) => kind === FileKind.Image).map(({ path }) => path);
