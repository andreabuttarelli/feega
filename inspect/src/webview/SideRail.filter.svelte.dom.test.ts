import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: undefined as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { ChatState, DeskAct, ProjectKind, ProjectStatus, type DeskChat, type MenuProject } from './project-menu';
import type { NamedSelection, ProjectFilterState } from './project-filter';

const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));

const project = (key: string, name: string, current = false, icon: string | null = null): MenuProject => ({ key, kind: ProjectKind.Open, name, status: ProjectStatus.Ready, working: false, waiting: 0, current, at: 0, icon, folder: `/work/${key}` });

const RECENT = Date.now() - 100_000;
const chat = (projectKey: string, id: string, title: string, updatedAt: number, state = ChatState.Idle): DeskChat => ({ project: projectKey, projectName: projectKey, icon: null, chat: id, title, agent: 'claude', slug: null, face: null, updatedAt: RECENT + updatedAt * 1000, state });

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

type Props = {
  filter?: ProjectFilterState;
  selections?: NamedSelection[];
  ontoast?: ReturnType<typeof vi.fn>;
  onact?: ReturnType<typeof vi.fn>;
  chats?: DeskChat[];
};

const show = (over: Props = {}) => {
  const onact = over.onact ?? vi.fn();
  const props = $state({
    open: true,
    projects: [project('shop', 'shop', true, 'data:image/svg+xml,shop'), project('blog', 'blog', false, 'data:image/svg+xml,blog'), project('docs', 'docs')],
    chats: over.chats ?? [chat('shop', 'mine', 'Hero', 3), chat('blog', 'other', 'Pricing', 2), chat('docs', 'third', 'Search', 1)],
    currentChat: 'mine',
    currentProject: 'shop',
    account: 'ada@x.test',
    team: null,
    usage: null,
    onact,
    filter: over.filter,
    selections: over.selections ?? [],
    ontoast: over.ontoast,
    onnewchat: vi.fn(),
    waiting: false,
    onsignin: vi.fn(),
    oncancel: vi.fn(),
    onsignout: vi.fn(),
    oninvite: null,
    onconnect: null,
    pairing: null,
    onpair: vi.fn(),
    logo
  });
  mounted = mount(SideRail, { target: document.body, props });
  flushSync();

  return { props, onact };
};

const click = (element: Element) => {
  (element as HTMLElement).click();
  flushSync();
};

const press = (element: Element, key: string, init: KeyboardEventInit = {}) => {
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  flushSync();
};

const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
};

const filterButton = () => document.querySelector<HTMLButtonElement>('[data-testid=rail-filter]')!;
const filterName = () => filterButton().getAttribute('aria-label') ?? '';
const searchButton = () => document.querySelector<HTMLButtonElement>('button[aria-label="Search chats"]')!;
const menu = () => document.querySelector<HTMLElement>('[data-testid=rail-filter-menu]');
const options = (kind: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid=rail-filter-option][data-kind=${kind}]`)];
const openMenu = () => {
  if (!menu()) {
    click(filterButton());
  }
};

describe('the project filter menu', () => {
  it('puts all projects first, draws projects with favicons and checks, and picks or toggles them', () => {
    const { onact } = show();

    expect(filterName()).toContain('Filter chats');
    openMenu();

    expect(options('all')[0]?.textContent).toContain('all projects');
    const rows = options('project');
    expect(rows.map((row) => row.dataset.project)).toEqual(['shop', 'blog', 'docs']);
    expect(rows[0]?.querySelector('img')?.getAttribute('src')).toContain('shop');
    expect(rows[0]?.querySelector<HTMLElement>('[data-testid=rail-filter-check]')?.getAttribute('aria-checked')).toBe('true');
    expect(rows[0]?.querySelector('[data-testid=rail-filter-check] svg')).not.toBeNull();

    click(rows[1]!);
    expect(onact).toHaveBeenCalledWith(DeskAct.FilterOnly, 'blog');
    expect(menu()).toBeNull();

    openMenu();
    const blog = options('project').find((row) => row.dataset.project === 'blog')!;
    click(blog.querySelector('[data-testid=rail-filter-check]')!);
    expect(onact).toHaveBeenLastCalledWith(DeskAct.FilterToggle, 'blog');
    expect(menu()).not.toBeNull();

    blog.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true }));
    flushSync();
    expect(onact).toHaveBeenLastCalledWith(DeskAct.FilterToggle, 'blog');
    expect(menu()).not.toBeNull();
  });

  it('says the project name, the count or the named selection', () => {
    const { props } = show({ filter: { keys: ['shop'], folders: ['/work/shop'], name: null } });
    expect(filterName()).toContain('Filter: shop');

    props.filter = { keys: ['shop', 'blog', 'docs'], folders: ['/work/shop', '/work/blog', '/work/docs'], name: null };
    flushSync();
    expect(filterName()).toContain('Filter: 3 projects');

    props.filter = { keys: ['shop', 'blog'], folders: ['/work/shop', '/work/blog'], name: 'work' };
    flushSync();
    expect(filterName()).toContain('Filter: work');
  });

  it('moves through rows with the keyboard and closes on Escape', () => {
    show();
    openMenu();
    const rows = [...document.querySelectorAll<HTMLElement>('[data-filter-row]')];
    rows[0]?.focus();
    press(rows[0]!, 'ArrowDown');
    expect(document.activeElement).toBe(rows[1]);
    press(rows[1]!, 'End');
    expect(document.activeElement).toBe(rows.at(-1));
    press(rows.at(-1)!, 'Home');
    expect(document.activeElement).toBe(rows[0]);
    press(rows[0]!, 'Escape');
    expect(menu()).toBeNull();
  });
});

describe('the waiting and search hints', () => {
  it('shows the waiting dot and its tip when chats wait in other projects', () => {
    show({
      filter: { keys: ['shop'], folders: ['/work/shop'], name: null },
      chats: [chat('shop', 'mine', 'Hero', 4, ChatState.Waiting), chat('blog', 'one', 'One', 3, ChatState.Waiting), chat('docs', 'two', 'Two', 2, ChatState.Waiting)]
    });

    const dot = document.querySelector<HTMLElement>('[data-testid=rail-filter-wait]')!;
    expect(dot.getAttribute('aria-label')).toBe('2 chats wait in other projects');
    expect(dot.classList.contains('waiting')).toBe(true);
    expect(filterButton().getAttribute('aria-label')).toContain('2 chats wait in other projects');
    expect(filterButton().getAttribute('aria-label')).toContain('Filter: shop');
  });

  it('searches inside the selection and offers the matches in other projects', async () => {
    const { props } = show({ filter: { keys: ['shop'], folders: ['/work/shop'], name: null } });
    click(searchButton());
    await Promise.resolve();
    const input = document.querySelector<HTMLInputElement>('[data-testid=rail-search]')!;
    expect(document.activeElement).toBe(input);
    type(input, 'pricing');
    expect(document.querySelectorAll('[data-testid=rail-chat]')).toHaveLength(0);

    const elsewhere = document.querySelector<HTMLButtonElement>('[data-testid=rail-search-elsewhere]')!;
    expect(elsewhere.textContent).toContain('1 in other projects');
    click(elsewhere);

    expect(document.querySelector('[data-testid=rail-chat][data-chat=other]')).not.toBeNull();
    props.filter = { keys: ['shop', 'blog'], folders: ['/work/shop', '/work/blog'], name: null };
    flushSync();
    expect(props.filter.keys).toHaveLength(2);

    press(input, 'Escape');
    expect(document.querySelector('[data-testid=rail-search]')).toBeNull();
    expect(document.querySelector('[data-testid=rail-chat][data-chat=other]')).not.toBeNull();
  });
});

describe('named selections', () => {
  const selections: NamedSelection[] = [
    { name: 'work', folders: ['/work/shop', '/work/blog'] },
    { name: 'studio', folders: ['/work/docs'] }
  ];

  it('lists them after the projects, picks one and renames or deletes it', () => {
    const ontoast = vi.fn();
    const { onact } = show({
      filter: { keys: ['shop', 'blog'], folders: ['/work/shop', '/work/blog'], name: 'work' },
      selections,
      ontoast
    });
    openMenu();

    const named = options('named');
    expect(named.map((row) => row.dataset.name)).toEqual(['work', 'studio']);
    expect(named[0]?.getAttribute('aria-checked')).toBe('true');

    click(named[0]!);
    expect(onact).toHaveBeenCalledWith(DeskAct.FilterNamed, 'work');
    expect(menu()).toBeNull();

    openMenu();
    const work = options('named').find((row) => row.dataset.name === 'work')!;
    click(work.querySelector('[data-testid=rail-filter-rename]')!);
    const input = document.querySelector<HTMLInputElement>('[data-testid=rail-filter-rename-input]')!;
    expect(input.value).toBe('work');
    expect(input.getAttribute('maxlength')).toBe('40');
    type(input, 'team');
    press(input, 'Enter');
    expect(onact).toHaveBeenCalledWith(DeskAct.FilterRename, 'work', 'team');

    const studio = options('named').find((row) => row.dataset.name === 'studio')!;
    click(studio.querySelector('[data-testid=rail-filter-delete]')!);
    expect(onact).toHaveBeenCalledWith(DeskAct.FilterDelete, 'studio');
    expect(ontoast).toHaveBeenCalled();
    const [, action] = ontoast.mock.calls[0] as [string, { label: string; run: () => void }];
    expect(action.label).toBe('Undo');
    action.run();
    expect(onact).toHaveBeenCalledWith(DeskAct.FilterRestore, 'studio', JSON.stringify(['/work/docs']));
  });

  it('offers save as with more than one project and keeps the name within 40 characters', () => {
    const { onact } = show({ filter: { keys: ['shop', 'blog'], folders: ['/work/shop', '/work/blog'], name: null } });
    openMenu();

    expect(document.querySelector('[data-testid=rail-filter-save]')?.textContent).toContain('save as…');
    click(document.querySelector('[data-testid=rail-filter-save]')!);
    const input = document.querySelector<HTMLInputElement>('[data-testid=rail-filter-save-input]')!;
    type(input, 'a'.repeat(60));
    press(input, 'Enter');
    expect(onact).toHaveBeenCalledWith(DeskAct.FilterSave, 'a'.repeat(40));
  });

  it('does not offer save as with one project', () => {
    show({ filter: { keys: ['shop'], folders: ['/work/shop'], name: null } });
    openMenu();

    expect(document.querySelector('[data-testid=rail-filter-save]')).toBeNull();
  });
});
