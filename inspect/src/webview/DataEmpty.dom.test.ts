import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DataEmpty from './DataEmpty.svelte';
import DataPanel from './DataPanel.svelte';
import { DataEmptyKind, dataAgentPrompt } from './data-agent-prompt';
import { Audience, Shape, SourceKind, ViewMode, type DataResult } from '../host/data/data-model';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const click = (testid: string) => {
  (document.querySelector(`[data-testid=${testid}]`) as HTMLElement).click();
  flushSync();
};

describe('Data mode with nothing to show', () => {
  it('opens the agent chat with the fresh prompt when there are no views', () => {
    const onagent = vi.fn();
    mounted = mount(DataEmpty, { target: document.body, props: { kind: DataEmptyKind.Fresh, onlink: () => undefined, onagent } });
    flushSync();

    click('data-empty-agent');

    expect(onagent).toHaveBeenCalledWith(dataAgentPrompt(DataEmptyKind.Fresh));
  });

  it('routes a view with no rows to the other variant, naming the view', () => {
    const onagent = vi.fn();
    const empty: DataResult = { id: 'waitlist', title: 'Waitlist', description: '', shape: Shape.Table, show: { shape: Shape.Table }, mode: ViewMode.Read, audience: Audience.Agency, source: SourceKind.Files, rows: [], total: 0, at: 0 };
    mounted = mount(DataPanel, { target: document.body, props: { result: empty, busy: false, outcomes: {}, onrefresh: () => undefined, onmore: () => undefined, onsave: () => undefined, onshow: null, onagent } });
    flushSync();

    expect(document.querySelector('[data-testid=data-empty]')).not.toBeNull();
    click('data-empty-agent');

    expect(onagent).toHaveBeenCalledWith(dataAgentPrompt(DataEmptyKind.NoRows, 'Waitlist'));
  });
});
