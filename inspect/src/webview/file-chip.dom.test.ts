vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost, type HostMessage } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';
import { fileRefsHeard } from './file-refs.svelte';

let mounted: ReturnType<typeof mount> | null = null;

const open = (text: string, state = AiState.Ready) => {
  const tohost = vi.fn<(message: HostMessage) => void>();
  ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
  ai.agent = 'claude';
  ai.state = state;
  ai.items = [{ kind: ItemKind.Agent, text }];
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost, capture: async () => null } });
  flushSync();

  return tohost;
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

describe('file chips in the chat', () => {
  it('asks the host about the paths a reply mentions, once', () => {
    const tohost = open('edit src/a/b.ts and [x](file:///p/app/src/c.ts#L1-L2)');

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.FileRefs, paths: expect.arrayContaining(['src/a/b.ts', '/p/app/src/c.ts']) });
    expect(tohost.mock.calls.filter(([m]) => m.kind === ToHost.FileRefs)).toHaveLength(1);
  });

  it('draws a chip once the host confirms the file, and a click opens it at the range', () => {
    const tohost = open('look at [page](file:///p/app/src/routes/+page.svelte#L155-L178)');
    fileRefsHeard({ '/p/app/src/routes/+page.svelte': 'src/routes/+page.svelte' });
    flushSync();

    const chip = document.querySelector<HTMLButtonElement>('.agent .file-chip')!;
    expect(chip.querySelector('svg')).not.toBeNull();
    expect(chip.textContent).toContain(':155-178');

    chip.click();

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.OpenFile, file: 'src/routes/+page.svelte', line: 155, endLine: 178 });
  });

  it('leaves a path the host rejects as plain text', () => {
    open('see src/missing/z.ts here');
    fileRefsHeard({ 'src/missing/z.ts': null });
    flushSync();

    expect(document.querySelector('.agent .file-chip')).toBeNull();
    expect(document.querySelector('.agent')!.textContent).toContain('src/missing/z.ts');
  });
});

describe('the run status line', () => {
  it('shows the agent avatar, animated, beside the working text', () => {
    open('hi', AiState.Busy);

    const line = document.querySelector('[data-testid="ai-activity"]')!;
    expect(line.querySelector('[data-testid="agent-avatar"]')).not.toBeNull();
    expect(line.textContent).toContain('Working');
  });

  it('shows the avatar once the run was stopped', () => {
    ai.items = [{ kind: ItemKind.Note, text: 'Stopped' }];
    open('hi');
    ai.items = [{ kind: ItemKind.Note, text: 'Stopped' }];
    flushSync();

    expect(document.querySelector('[data-testid="ai-stopped"] [data-testid="agent-avatar"]')).not.toBeNull();
  });
});
