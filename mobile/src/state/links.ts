import { relativeTo } from './project-path';

export enum LinkKind {
  Table = 'table',
  View = 'view',
  Board = 'board',
  Element = 'element'
}

export type Chip = { kind: LinkKind; label: string; id: string; item: string | null };

export type FileAt = { path: string; line: number | null; endLine: number | null };

const FEEGA = /^feega:(\w+)\/([\w/-]+)$/;
const ELEMENT_ID = /^([\w-]+)\/([\w-]+)$/;
const FILE = /^([\w@.-]+\/)*[\w@.-]+\.[A-Za-z][\w]{0,7}(?::(\d+)(?:-(\d+))?)?$/;
const LINES = /:(\d+)(?:-(\d+))?$/;

export function chipOf(label: string, url: string): Chip | null {
  const match = FEEGA.exec(url);
  const kind = Object.values(LinkKind).find((known) => known === match?.[1]);
  if (!match || !kind) {
    return null;
  }

  const element = kind === LinkKind.Element ? ELEMENT_ID.exec(match[2]) : null;

  return element ? { kind, label, id: element[1], item: element[2] } : { kind, label, id: match[2], item: null };
}

export function fileOf(text: string): FileAt | null {
  if (!FILE.test(text)) {
    return null;
  }

  const lines = LINES.exec(text);

  return { path: text.replace(LINES, ''), line: lines ? Number(lines[1]) : null, endLine: lines?.[2] ? Number(lines[2]) : null };
}

export function fileInProject(cwd: string | undefined, text: string): FileAt | null {
  const file = fileOf(relativeTo(cwd, text));

  return file && { ...file, path: text.replace(LINES, '') };
}
