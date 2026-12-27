import type { WebContents } from 'electron';
import type { Log } from './editor-watch';

export type EditorFault = { what: string; at: string };

const ERROR_LEVEL = 3;
const FAULTS_TOLD = 20;
const UNCAUGHT = /^Uncaught/;
const SVELTE_CODE = /svelte\.dev\/e\/(\w+)/;
const ERROR_NAME = /\b(\w*(?:Error|Exception))\b/;

const BUILD_HASH = /-[0-9a-f]{8}(?=\.js$)/;

const fileOf = (url: string) => (url.split(/[?#]/)[0].split('/').pop() ?? '').replace(BUILD_HASH, '');

export function faultOf(message: string, url: string, line: number): EditorFault | null {
  return UNCAUGHT.test(message) ? { what: SVELTE_CODE.exec(message)?.[1] ?? ERROR_NAME.exec(message)?.[1] ?? 'unknown', at: `${fileOf(url)}:${line}` } : null;
}

export function logFaults(contents: WebContents, editorUrl: () => string, log: Log) {
  const told = new Set<string>();

  contents.on('console-message', (_event, level, message, line, url) => {
    const fault = level === ERROR_LEVEL && editorUrl() !== '' && url.startsWith(editorUrl()) ? faultOf(message, url, line) : null;
    const key = `${fault?.what} ${fault?.at}`;
    if (!fault || told.has(key) || told.size >= FAULTS_TOLD) {
      return;
    }
    told.add(key);
    log('editor-error', fault);
  });
}
