import type { FileRef } from './file-ref';

const SHORT_PATH = 28;
const FILE_ICON = '<svg class="file-icon" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/></svg>';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

const escaped = (text: string): string => text.replace(/[&<>"]/g, (c) => ESCAPES[c]);

const COPY_FOLDER = /^.*[\\/]\.feega-worktrees[\\/][^\\/]+[\\/]/;

export const inCopy = (path: string): boolean => COPY_FOLDER.test(path);

const nameOf = (path: string): string => {
  if (path.length <= SHORT_PATH || !path.includes('/')) {
    return `<span class="name">${escaped(path)}</span>`;
  }
  const parts = path.split('/');
  const name = parts.pop()!;

  return `<span class="name"><span class="dir">${escaped(parts.pop()!)}/</span>${escaped(name)}</span>`;
};

const rangeOf = ({ line, endLine }: FileRef): string => {
  if (line === undefined) {
    return '';
  }

  return `<span class="lines">:${line}${endLine === undefined ? '' : `-${endLine}`}</span>`;
};

export function fileChip(path: string, at: FileRef): string {
  const data = `data-file="${escaped(path)}"${at.line === undefined ? '' : ` data-line="${at.line}"`}${at.endLine === undefined ? '' : ` data-end="${at.endLine}"`}`;

  return `<button type="button" class="file-chip" ${data} title="${escaped(path)}">${FILE_ICON}${nameOf(path.replace(COPY_FOLDER, ''))}${rangeOf(at)}</button>`;
}

const ROOT = '(?:/(?:Users|home|private|tmp|var|Volumes|root|vercel|workspace)/|~/|[A-Za-z]:[\\\\/])';
const WHOLE_PATH = new RegExp(`^${ROOT}[^\\n]+$`);
const PROSE_PATH = new RegExp(`(?<![\\w/:.@#=(\\-\\\\])${ROOT}[^\\s()\\[\\]"'<>&;,\\u0000]*[^\\s()\\[\\]"'<>&;,.:!?\\u0000]`, 'g');

export function pathChip(escapedPath: string): string | null {
  const name = WHOLE_PATH.test(escapedPath) ? escapedPath.split(/[\\/]/).filter(Boolean).pop() : undefined;

  return name ? `<span class="path-chip" title="${escapedPath}">${name}</span>` : null;
}

export const pathsProsed = (text: string, slot: (html: string) => string): string =>
  text.replace(PROSE_PATH, (path) => {
    const chip = pathChip(path);

    return chip ? slot(chip) : path;
  });
