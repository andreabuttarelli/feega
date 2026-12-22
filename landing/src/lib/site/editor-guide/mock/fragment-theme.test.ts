import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(import.meta.dirname, path), 'utf8');
const editorTheme = read('../../../../../../inspect/src/webview/theme.css');
const fragmentTheme = read('./fragment.css');

const SURFACE_TOKENS = ['--ui-panel', '--ui-input'];

const declaration = (css: string, token: string) => css.match(new RegExp(`^\\s*${token}: (.+);$`, 'm'))?.[1];

const darkBlock = (css: string) => css.slice(css.indexOf('body.vscode-dark'), css.indexOf('html,\nbody'));

describe('fragment mocks follow the editor theme', () => {
  it.each(SURFACE_TOKENS)('%s uses the dark editor formula', (token) => {
    expect(declaration(fragmentTheme, token)).toBe(declaration(darkBlock(editorTheme), token));
  });
});
