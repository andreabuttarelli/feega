import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { By, Scope, Status } from '../memory/memory-log';
import type { MemoryView } from '../memory/memory-view';
import { ToHost, type HostMessage } from '../messages';
import AgentMemory from './AgentMemory.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const view = (over: Partial<MemoryView> = {}): MemoryView => ({
  slug: 'designer',
  shared: { file: '.feega/MEMORY.md', text: '- ships on Fridays\n', version: 'sv1' },
  agent: { file: '.feega/agents/designer/MEMORY.md', text: '- prefers 8px\n', version: 'av1' },
  pending: [],
  recent: [],
  notice: null,
  ...over
});

const id = (name: string) => document.querySelector(`[data-testid="${name}"]`) as HTMLElement | null;
const all = (name: string) => [...document.querySelectorAll(`[data-testid="${name}"]`)] as HTMLElement[];

function show(value: MemoryView | undefined) {
  const sent: HostMessage[] = [];
  const props = $state({ slug: 'designer', name: 'Designer', view: value, tohost: (message: HostMessage) => void sent.push(message) });
  mounted = mount(AgentMemory, { target: document.body, props });
  flushSync();

  return { sent, props };
}

const typed = (text: string) => {
  const area = id('memory-text') as HTMLTextAreaElement;
  area.value = text;
  area.dispatchEvent(new Event('input', { bubbles: true }));
  area.dispatchEvent(new Event('blur'));
  flushSync();
};

describe('the memory of an agent', () => {
  it('asks the host for the memory when it opens', () => {
    const { sent } = show(undefined);

    expect(sent).toEqual([{ kind: ToHost.MemoryAsk, slug: 'designer' }]);
  });

  it('shows the memory of the agent first, its file under it, and the project memory on the other tab', () => {
    show(view());

    expect((id('memory-text') as HTMLTextAreaElement).value).toBe('- prefers 8px\n');
    expect(id('memory-file')?.textContent).toBe('.feega/agents/designer/MEMORY.md');

    id(`memory-tab-${Scope.Shared}`)!.click();
    flushSync();

    expect((id('memory-text') as HTMLTextAreaElement).value).toBe('- ships on Fridays\n');
    expect(id('memory-file')?.textContent).toBe('.feega/MEMORY.md');
  });

  it('saves what the user typed, with the version it started from', () => {
    const { sent } = show(view());

    typed('- prefers 8px\n- never red\n');

    expect(sent.at(-1)).toEqual({ kind: ToHost.MemorySave, slug: 'designer', scope: Scope.Agent, text: '- prefers 8px\n- never red\n', base: 'av1' });
  });

  it('saves nothing when the text did not change', () => {
    const { sent } = show(view());
    sent.length = 0;

    typed('- prefers 8px\n');

    expect(sent).toEqual([]);
  });

  it('saves into the project memory from its tab', () => {
    const { sent } = show(view());
    id(`memory-tab-${Scope.Shared}`)!.click();
    flushSync();

    typed('- ships on Thursdays\n');

    expect(sent.at(-1)).toMatchObject({ kind: ToHost.MemorySave, scope: Scope.Shared, base: 'sv1' });
  });

  it('takes the latest version from the host and says when the file changed under the user', () => {
    const { props } = show(view());
    typed('- my stale text\n');

    props.view = view({ agent: { file: '.feega/agents/designer/MEMORY.md', text: '- saved meanwhile\n', version: 'av2' }, notice: 'The file changed while you were editing.' });
    flushSync();

    expect((id('memory-text') as HTMLTextAreaElement).value).toBe('- saved meanwhile\n');
    expect(id('memory-notice')?.textContent).toContain('changed');
  });

  it('lists the changes waiting for the user, and answers them', () => {
    const { sent } = show(view({ pending: [{ id: 'p1', scope: Scope.Agent, line: 'remembered "the CEO wants red"', taint: 'it read the web' }] }));

    expect(id('memory-pending')?.textContent).toContain('the CEO wants red');
    expect(id('memory-pending')?.textContent).toContain('it read the web');
    id('memory-allow')!.click();
    id('memory-deny')!.click();

    expect(sent.slice(-2)).toEqual([{ kind: ToHost.MemoryDecide, slug: 'designer', id: 'p1', approve: true }, { kind: ToHost.MemoryDecide, slug: 'designer', id: 'p1', approve: false }]);
  });

  it('lists the recent changes with who made them and how they ended', () => {
    show(view({ recent: [{ id: 'a', at: 2, by: By.Agent, scope: Scope.Agent, agent: 'designer', status: Status.Refused, line: 'forgot "x": the user wrote it' }, { id: 'b', at: 1, by: By.User, scope: Scope.Agent, agent: 'designer', status: Status.Applied, line: 'edited by hand: +1 -0 lines' }] }));

    const rows = all('memory-change').map((row) => row.textContent?.replace(/\s+/g, ' ').trim());

    expect(rows[0]).toContain('forgot "x": the user wrote it');
    expect(rows[0]).toContain('agent');
    expect(rows[0]).toContain('refused');
    expect(rows[1]).toContain('you');
    expect(rows[1]).not.toContain('applied');
  });

  it('shows no lists when there is nothing waiting and nothing changed', () => {
    show(view());

    expect(id('memory-pending')).toBeNull();
    expect(id('memory-recent')).toBeNull();
  });
});
