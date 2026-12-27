import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import { AiState, ToHost } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';
import { openDocument } from './view-actions.svelte';

vi.mock('./view-actions.svelte', async (original) => ({ ...(await original()), openDocument: vi.fn(() => true) }));

const clickChip = (column: boolean, file: string) => {
  Object.assign(ai, { agents: [{ id: 'claude', label: 'Claude Code', installed: true }], agent: 'claude', state: AiState.Ready, items: [{ kind: ItemKind.Agent, text: 'done' }] });
  const tohost = vi.fn();
  const mounted = mount(AiPanel, { target: document.body, props: { context: null, column, tohost, capture: async () => null } });
  flushSync();
  const chip = document.createElement('button');
  chip.className = 'file-chip';
  chip.dataset.file = file;
  document.querySelector('.agent')!.append(chip);
  chip.click();
  unmount(mounted);

  return tohost.mock.calls.map(([message]) => message.kind).includes(ToHost.OpenFile);
};

it('opens a Markdown file named in the chat column as a tab', () => {
  expect(clickChip(true, 'notes.md')).toBe(false);
  expect(openDocument).toHaveBeenCalledWith('notes.md');
});

it('leaves every other file, and the classic panel, to the editor', () => {
  expect(clickChip(true, 'src/app.ts')).toBe(true);
  expect(clickChip(false, 'notes.md')).toBe(true);
});
