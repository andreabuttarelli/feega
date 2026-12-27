import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Prefs } from '../messages';
import type { Attached } from '../attachments';
import type { AcpId } from './ai/acp-agents';
import type { Picture } from './ai/agent-session';

export type FirstRequest = { agent: AcpId; request: string; prompt: string; images?: Picture[]; files?: Attached[] };

export const FIRST_REQUEST_FILE = join('.feega', 'first-request.json');

const pathIn = (root: string) => join(root, FIRST_REQUEST_FILE);

export const writeFirstRequest = (root: string, request: FirstRequest): void => {
  mkdirSync(dirname(pathIn(root)), { recursive: true });
  writeFileSync(pathIn(root), JSON.stringify(request));
};

export const readFirstRequest = (root: string): FirstRequest | null => {
  try {
    const found = JSON.parse(readFileSync(pathIn(root), 'utf8')) as Partial<FirstRequest>;

    return typeof found.agent === 'string' && typeof found.request === 'string' && typeof found.prompt === 'string' ? { agent: found.agent, request: found.request, prompt: found.prompt, images: found.images ?? [], files: found.files ?? [] } : null;
  } catch {
    return null;
  }
};

export const dropFirstRequest = (root: string): void => rmSync(pathIn(root), { force: true });

const DESIGN_PREFS = { size: 'full', custom: null, barClosed: false, editorMode: 'design', pageMode: 'canvas' } as const;

export const designPrefsFor = (saved: Prefs | undefined): Prefs | null => (saved === undefined ? { ...DESIGN_PREFS } : null);
