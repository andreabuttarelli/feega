import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ChatZ } from './chat-stack';

const zOf = (file: string, selector: string): number => {
  const css = readFileSync(new URL(file, import.meta.url), 'utf8');
  const block = css.match(new RegExp(`${selector.replace('.', '\\.')}\\s*\\{[^}]*\\}`))?.[0] ?? '';
  const value = block.match(/z-index:\s*([^;]+);/)?.[1]?.trim() ?? '0';
  const token = value.match(/^var\((--[\w-]+)\)$/)?.[1];
  const resolved = token ? readFileSync(new URL('./theme.css', import.meta.url), 'utf8').match(new RegExp(`${token}:\\s*(\\d+)`))?.[1] : value;
  return Number(resolved ?? 0);
};

describe('menus open above the agent chat', () => {
  it('puts dropdown menus above the chat windows', () => {
    expect(zOf('./theme.css', '.dropdown-menu')).toBeGreaterThan(zOf('./ChatWindows.svelte', '.layer'));
  });
});

describe('the agent menus open above the chat windows', () => {
  it('puts the model, effort, provider and agent menus above the chat layer', () => {
    expect(zOf('./AiPanel.svelte', ':global\\(.agent-menu\\)')).toBeGreaterThan(zOf('./ChatWindows.svelte', '.layer'));
  });
});

describe('floating chat sits above the stage panels', () => {
  it('isolates the stage stacking context below the floating chat', () => {
    const css = readFileSync(new URL('./ViewArea.svelte', import.meta.url), 'utf8');
    const stageBlock = css.match(/\n  \.chat-stage\s*\{\s*z-index[^}]*\}/)?.[0] ?? '';

    expect(stageBlock).toMatch(/z-index:\s*\d+;/);
    expect(zOf('./ViewArea.svelte', '\n  .view-body')).toBeLessThan(ChatZ.Floating);
    expect(readFileSync(new URL('./ChatShell.svelte', import.meta.url), 'utf8')).toMatch(/\.chat-shell\.floating :global\(\.chat-column\)\s*\{[^}]*z-index: var\(--float-z\);/);
  });
});

describe('modal dialogs open above the agent chat', () => {
  it('keeps a dialog above the chat windows and the menus that float over it', () => {
    const dialog = zOf('./Dialog.svelte', '.scrim');

    expect(dialog).toBeGreaterThan(zOf('./ChatWindows.svelte', '.layer'));
    expect(dialog).toBeGreaterThan(zOf('./theme.css', '.dropdown-menu'));
    expect(dialog).toBeLessThan(zOf('./WorktreeFrame.svelte', '.border'));
    expect(dialog).toBeLessThan(zOf('./SessionEnded.svelte', '.ended'));
  });
});

describe('full height panels open above the top bar', () => {
  const bar = () => zOf('./ChatShell.svelte', '.shell-bar');

  it('keeps the worktrees drawer and the compare view above it', () => {
    expect(zOf('./WorktreePanel.svelte', '.scrim')).toBeGreaterThan(bar());
    expect(zOf('./WorktreePanel.svelte', '.overlay')).toBeGreaterThan(bar());
    expect(zOf('./CompareView.svelte', '.compare')).toBeGreaterThan(bar());
  });

  it('keeps the drawer tooltips above the drawer', () => {
    expect(zOf('./RailTip.svelte', ':global\\(.rail-tip\\)')).toBeGreaterThan(zOf('./WorktreePanel.svelte', '.overlay'));
  });
});
