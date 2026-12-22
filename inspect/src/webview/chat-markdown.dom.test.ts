vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AiState } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';

const unwrapGlobal = (css: string) => {
  let out = '';
  let at = 0;
  const token = ':global(';

  while (at < css.length) {
    const start = css.indexOf(token, at);
    if (start < 0) {
      out += css.slice(at);
      break;
    }
    out += css.slice(at, start);
    let depth = 1;
    let cursor = start + token.length;
    while (cursor < css.length && depth > 0) {
      depth += css[cursor] === '(' ? 1 : css[cursor] === ')' ? -1 : 0;
      if (depth > 0) {
        cursor += 1;
      }
    }
    out += css.slice(start + token.length, cursor);
    at = cursor + 1;
  }

  return out;
};

const TOKENS = Object.fromEntries([...readFileSync(resolve(__dirname, 'theme.css'), 'utf8').matchAll(/(--(?:chat|ui-text)-[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));

const resolveTokens = (css: string): string => {
  const resolved = css.replace(/var\((--(?:chat|ui-text)-[\w-]+)\)/g, (_, name) => TOKENS[name]);

  return resolved === css ? css : resolveTokens(resolved);
};

const SOURCE_CSS = resolveTokens(unwrapGlobal(/<style>([\s\S]*)<\/style>/.exec(readFileSync(resolve(__dirname, 'AiPanel.svelte'), 'utf8'))![1]));

let mounted: ReturnType<typeof mount> | null = null;

const say = (text: string) => {
  ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
  ai.agent = 'claude';
  ai.state = AiState.Ready;
  ai.items = [{ kind: ItemKind.Agent, text }];
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost: vi.fn(), capture: async () => null } });
  flushSync();

  return document.querySelector('.agent') as HTMLElement;
};

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  ai.items = [];
  ai.agent = null;
  ai.agents = [];
  ai.state = AiState.Idle;
});

beforeAll(() => {
  document.head.insertAdjacentHTML('beforeend', `<style>${SOURCE_CSS}</style>`);
});

describe('an agent message', () => {
  it('has no provider logo beside it', () => {
    say('hello');

    expect(document.querySelector('.reply-mark')).toBeNull();
    expect(document.querySelector('.reply .glyph')).toBeNull();
  });

  it('shows a table as a real table, not raw pipes', () => {
    const message = say('| Persona | Goal |\n| --- | --- |\n| Ana | Buy |\n| Bo | Browse |\n| Cy | Compare |\n| Di | Leave |');

    expect(message.querySelector('table')).not.toBeNull();
    expect(message.querySelectorAll('tbody tr')).toHaveLength(4);
    expect(message.textContent).not.toContain('|');
  });

  it('shows code blocks and inline code', () => {
    const message = say('Run `npm i`\n\n```sh\nnpm test\n```');

    expect(message.querySelector('p code')?.textContent).toBe('npm i');
    expect(message.querySelector('pre code')?.textContent).toBe('npm test');
    expect(message.querySelector('[data-copy]')).not.toBeNull();
  });

  it('copies a code block from its button', () => {
    const writeText = vi.fn();
    Object.assign(navigator, { clipboard: { writeText } });
    const message = say('```\nnpm test\n```');

    (message.querySelector('[data-copy]') as HTMLButtonElement).click();

    expect(writeText).toHaveBeenCalledWith('npm test');
  });

  it('reads at a comfortable size, with space between paragraphs, lists and headings', () => {
    const message = say('Hello there.\n\nSecond paragraph.\n\n- one\n- two\n\n## Title\n\nUse `npm i` now.');
    const body = getComputedStyle(message);
    const paragraph = message.querySelector('p') as HTMLElement;
    const item = message.querySelector('li') as HTMLElement;
    const heading = message.querySelector('h4') as HTMLElement;
    const code = message.querySelector('code') as HTMLElement;

    expect(body.fontSize).toBe('13.5px');
    expect(body.lineHeight).toBe('1.5');
    expect(getComputedStyle(paragraph).marginBottom).toBe('10px');
    expect(getComputedStyle(item).marginBottom).toBe('6px');
    expect(getComputedStyle(heading).fontSize).toBe('15px');
    expect(getComputedStyle(code).fontSize).toBe('12.5px');
  });

  it('keeps the user message at the same body size', () => {
    ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
    ai.agent = 'claude';
    ai.state = AiState.Ready;
    ai.items = [{ kind: ItemKind.User, text: 'Make the heading larger', context: null }];
    mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost: vi.fn(), capture: async () => null } });
    flushSync();
    const user = document.querySelector('.user') as HTMLElement;

    expect(getComputedStyle(user).fontSize).toBe('13.5px');
    expect(getComputedStyle(user).lineHeight).toBe('1.5');
    expect(getComputedStyle(document.querySelector('textarea')!).fontSize).toBe('13.5px');
  });

  it('escapes raw html instead of running it', () => {
    const message = say('<img src=x onerror=alert(1)> and <script>bad()</script>');

    expect(message.querySelector('img')).toBeNull();
    expect(message.querySelector('script')).toBeNull();
    expect(message.textContent).toContain('<script>bad()</script>');
  });
});
