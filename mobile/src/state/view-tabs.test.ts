import { describe, expect, it } from 'vitest';
import { ChatSide } from '../../../packages/desktop-ui/src/shell';
import { CardKind, ItemKind, ProposalState, type Item, type Proposal } from '../transport/types';
import { ArtifactTabShape, ViewTabKind, artifactTabOf, chatViewsOf, emptyTabs, fileTabOf, flipSide, openTab, pageTabOf, projectsTab, proposalTabOf, removeTab, reopenTab, selectTab, swipesTab } from './view-tabs';

const proposal = (id: string, chat: string | null): Proposal => ({
  id,
  kind: CardKind.Proposal,
  chat,
  files: 2,
  added: 10,
  removed: 4,
  agent: 'Claude',
  title: `Proposal ${id}`,
  route: '/pricing',
  summary: 'Updated pricing',
  paths: ['src/Pricing.svelte'],
  pr: null,
  note: null,
  state: ProposalState.Ready,
  beforeUrl: `https://example.com/${id}/before`,
  afterUrl: `https://example.com/${id}/after`,
  project: 'site'
});

describe('view tabs state', () => {
  it('opens tabs, deduplicates by id, and activates existing tabs', () => {
    const first = pageTabOf({ title: 'Home', route: '/', url: 'https://example.com/' });
    const second = fileTabOf({ chat: 'c1', path: 'src/App.tsx', line: 12 });

    let state = openTab(emptyTabs(), first);
    state = openTab(state, second);
    state = openTab(state, { ...first, title: 'Home updated' });

    expect(state.tabs.map((tab) => tab.id)).toEqual([first.id, second.id]);
    expect(state.active).toBe(first.id);
    expect(state.tabs[0].title).toBe('Home updated');
  });

  it('closes active tab, selects neighbor, and reopens closed tab', () => {
    const a = projectsTab();
    const b = swipesTab();
    const c = artifactTabOf({ chat: 'c1', path: 'notes/plan.md', title: 'Plan', shape: ArtifactTabShape.Note });

    let state = openTab(openTab(openTab(emptyTabs(), a), b), c);
    state = selectTab(state, b.id);
    state = removeTab(state, b.id);

    expect(state.tabs.map((tab) => tab.id)).toEqual([a.id, c.id]);
    expect(state.active).toBe(c.id);
    expect(state.closed.map((tab) => tab.id)).toEqual([b.id]);

    state = reopenTab(state);
    expect(state.tabs.map((tab) => tab.id)).toEqual([a.id, c.id, b.id]);
    expect(state.active).toBe(b.id);
    expect(state.closed).toEqual([]);
  });

  it('flips chat side between left and right', () => {
    const initial = emptyTabs();
    expect(initial.side).toBe(ChatSide.Left);
    expect(flipSide(initial).side).toBe(ChatSide.Right);
    expect(flipSide(flipSide(initial)).side).toBe(ChatSide.Left);
  });

  it('extracts real previews and matching proposals for a chat without duplicates', () => {
    const p1 = proposal('p1', 'c1');
    const p2 = proposal('p2', 'c2');
    const items: Item[] = [
      { kind: ItemKind.Preview, preview: { id: 'pv1', title: 'Agents', route: '/agents', url: 'https://example.com/agents' } },
      { kind: ItemKind.Proposal, proposal: p1 }
    ];

    const views = chatViewsOf(items, [p1, p2], 'c1');
    expect(views.map((tab) => tab.kind)).toEqual([ViewTabKind.Page, ViewTabKind.Proposal]);
    expect(views.map((tab) => tab.id)).toEqual([pageTabOf({ title: 'Agents', route: '/agents', url: 'https://example.com/agents' }).id, proposalTabOf(p1).id]);
  });
});
