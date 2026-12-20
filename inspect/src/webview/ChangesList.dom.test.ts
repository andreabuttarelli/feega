import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiffLineKind, GitHost, GitState, PrState, ToHost, type ChangeRow } from '../messages';
import { ai } from './ai-state.svelte';
import ChangesList from './ChangesList.svelte';
import { git } from './git-state.svelte';

const sent: { kind: ToHost }[] = [];

vi.mock('./host', () => ({
  toHost: (message: { kind: ToHost; open?: boolean }) => {
    sent.push(message);
    if (message.kind === 'git-open' && git.view) {
      git.view = { ...git.view, open: message.open ?? false };
    }
  },
  request: (message: { kind: ToHost }) => (sent.push(message), new Promise(() => undefined))
}));

const ROWS: ChangeRow[] = [
  { id: 1, at: 'src/Hero.svelte:4:2', prop: 'padding', value: '24px', scope: '', files: ['src/Hero.svelte'], time: 0 },
  { id: 2, at: 'src/Hero.svelte:9:2', prop: 'color', value: 'red', scope: '', files: ['src/Hero.svelte'], time: 0 },
  { id: 3, at: 'src/Nav.svelte:3:1', prop: 'gap', value: '8px', scope: '', files: ['src/Nav.svelte'], time: 0 }
];

let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  git.view = { state: GitState.Ready, branch: 'main', upstream: 'origin/main', remote: 'origin', ahead: 0, behind: 0, feega: ['src/Hero.svelte', 'src/Nav.svelte'], others: [], message: 'Update padding', open: false, host: GitHost.Other };
  git.result = null;
  git.pending = false;
  sent.length = 0;
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = (changes: ChangeRow[] = ROWS) => {
  const handlers = { onselect: vi.fn(), onopen: vi.fn(), ondiff: vi.fn(), onrevert: vi.fn(), onrevertall: vi.fn(), onscm: vi.fn(), onai: vi.fn(), oncopy: vi.fn() };
  mounted = mount(ChangesList, { target: document.body, props: { changes, ...handlers } });
  flushSync();

  return handlers;
};

const byId = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const click = (id: string) => {
  byId(id)!.click();
  flushSync();
};

describe('the changes panel', () => {
  it('copies the session when asked', () => {
    const { oncopy } = show();

    click('copy-session');

    expect(oncopy).toHaveBeenCalledOnce();
  });

  it('has no revert icon in the header', () => {
    show();

    expect(document.querySelector('[aria-label="Revert all"]')).toBeNull();
    expect(document.querySelector('header')).toBeNull();
  });

  it('discards everything only after an inline confirm that counts the files', () => {
    const { onrevertall } = show();

    click('discard-all');

    expect(onrevertall).not.toHaveBeenCalled();
    expect(byId('discard-confirm')!.textContent).toContain('2 files');
    expect(byId('discard-confirm')!.textContent).toContain("can't be undone");
  });

  it('does nothing when the confirm is cancelled', () => {
    const { onrevertall } = show();

    click('discard-all');
    click('discard-cancel');

    expect(onrevertall).not.toHaveBeenCalled();
    expect(byId('discard-confirm')).toBeNull();
  });

  it('focuses Cancel when the confirm opens', () => {
    show();

    click('discard-all');

    expect(document.activeElement).toBe(byId('discard-cancel'));
  });

  it('reverts everything through the existing path on confirm', () => {
    const { onrevertall } = show();

    click('discard-all');
    click('discard-yes');

    expect(onrevertall).toHaveBeenCalledTimes(1);
  });

  it('asks before reverting a single edit', () => {
    const { onrevert } = show();

    (document.querySelectorAll('.row')[0].querySelector('[data-testid="revert-one"]') as HTMLElement).click();
    flushSync();

    expect(onrevert).not.toHaveBeenCalled();

    byId('revert-one-yes')!.click();

    expect(onrevert).toHaveBeenCalledWith(1);
  });

  it('keeps the composer collapsed to one line until expanded', () => {
    show();

    expect(byId('git-message')!.tagName).toBe('INPUT');
    expect(byId('git-files')).toBeNull();
    expect(byId('git-scope')).toBeNull();

    click('git-toggle');

    expect(byId('git-message')!.tagName).toBe('TEXTAREA');
  });

  it('docks the composer after the list', () => {
    show();

    const list = byId('changes-list')!;
    const dock = byId('changes-dock')!;

    expect(list.compareDocumentPosition(dock) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dock.contains(byId('git-commit'))).toBe(true);
    expect(dock.contains(byId('discard-all'))).toBe(true);
  });
});

const setView = (patch: Partial<NonNullable<typeof git.view>>) => (git.view = { ...git.view!, ...patch });

describe('the sync notice', () => {
  it('offers an update under the branch when behind, once', () => {
    setView({ behind: 1, feega: [], others: [] });
    show([]);

    expect(byId('sync-text')!.textContent).toBe('main is 1 commit behind origin/main');
    expect(document.body.textContent!.match(/behind origin\/main/g)).toHaveLength(1);
    expect(byId('git-commit')!.textContent).not.toContain('behind');

    click('git-update');

    expect(sent.map((m) => m.kind)).toContain(ToHost.GitUpdate);
  });

  it('asks for a push when ahead', () => {
    setView({ ahead: 2 });
    show();

    expect(byId('sync-text')!.textContent).toBe('main is 2 commits ahead of origin/main');

    click('git-push');

    expect(sent.map((m) => m.kind)).toContain(ToHost.GitPush);
  });

  it('is absent when the branch is level with its remote', () => {
    show();

    expect(byId('sync-notice')).toBeNull();
  });
});

describe('the pull request notice', () => {
  const CONFLICTS = { state: PrState.Conflicts, number: 7, url: 'https://github.com/ada/shop/pull/7', base: 'main', files: ['src/Hero.svelte', 'src/Nav.svelte'] };

  beforeEach(() => {
    ai.agents = [{ id: 'opencode', label: 'OpenCode', installed: true }] as typeof ai.agents;
    ai.agent = 'opencode';
  });

  afterEach(() => {
    git.pr = { state: PrState.None, number: null, url: null, base: null, files: [] };
  });

  it('asks the host for the pull request when the panel opens', () => {
    show();

    expect(sent.map((m) => m.kind)).toContain(ToHost.GitPr);
  });

  it('lists the conflicting files and hands them to the agent', () => {
    git.pr = CONFLICTS;
    const { onai } = show();

    expect(byId('pr-text')!.textContent).toBe('Pull request #7 conflicts with main');
    expect(byId('pr-files')!.textContent).toContain('src/Hero.svelte');
    expect(byId('pr-files')!.textContent).toContain('src/Nav.svelte');

    click('pr-resolve');

    expect(sent).toContainEqual({ kind: ToHost.GitResolvePr, agent: 'opencode' });
    expect(onai).toHaveBeenCalledOnce();
  });

  it('is absent without conflicts', () => {
    show();

    expect(byId('pr-notice')).toBeNull();
  });
});

describe('the commit area without changes', () => {
  it('collapses to one muted line and locks', () => {
    setView({ feega: [], others: [] });
    show([]);

    expect(byId('git-idle')!.textContent).toBe('No changes to commit');
    for (const id of ['git-message', 'git-scope', 'git-toggle', 'git-quick', 'git-commit-button', 'discard-all', 'copy-session']) {
      expect(byId(id)).toBeNull();
    }
  });

  it('expands to the message, scope and commit buttons with changes', () => {
    show();

    expect(byId('git-idle')).toBeNull();
    for (const id of ['git-message', 'git-toggle', 'git-quick', 'discard-all', 'copy-session']) {
      expect(byId(id)).not.toBeNull();
    }
  });
});

const ctx = (n: number, text: string) => ({ kind: DiffLineKind.Context, old: n, now: n, text });

const REVIEWED: ChangeRow[] = [
  {
    id: 9,
    at: 'src/lib/Button.svelte:4:2',
    prop: 'padding',
    value: '16px',
    scope: '',
    files: ['src/lib/Button.svelte'],
    time: 0,
    summary: 'padding 12px → 16px',
    diffs: [
      {
        path: 'src/lib/Button.svelte',
        added: 1,
        removed: 1,
        hunks: [{ lines: [ctx(3, '.btn {'), { kind: DiffLineKind.Removed, old: 4, now: null, text: '  padding: 12px;' }, { kind: DiffLineKind.Added, old: null, now: 4, text: '  padding: 16px;' }, ctx(5, '}')] }]
      }
    ],
    blast: { name: 'Button', places: 3, sites: [{ file: 'src/Home.svelte', line: 3 }, { file: 'src/Pricing.svelte', line: 8 }, { file: 'src/Team.svelte', line: 2 }] }
  }
];

const showReviewed = () => {
  const handlers = { onselect: vi.fn(), onopen: vi.fn(), ondiff: vi.fn(), onrevert: vi.fn(), onrevertall: vi.fn(), onscm: vi.fn(), onai: vi.fn() };
  mounted = mount(ChangesList, { target: document.body, props: { changes: REVIEWED, ...handlers } });
  flushSync();

  return handlers;
};

describe('the change review', () => {
  it('summarises the edit and counts the lines per file', () => {
    showReviewed();

    const row = document.querySelector('.row')!;
    expect(row.querySelector('[data-testid="change-summary"]')!.textContent).toBe('padding 12px → 16px');
    expect(row.querySelector('[data-testid="change-stat"]')!.textContent).toBe('+1 −1');
  });

  it('expands to the exact old and new lines, colour-coded', () => {
    showReviewed();

    expect(byId('change-diff')).toBeNull();
    click('change-stat');

    const diff = byId('change-diff')!;
    expect(diff.querySelector('.removed')!.textContent).toContain('padding: 12px;');
    expect(diff.querySelector('.added')!.textContent).toContain('padding: 16px;');
    expect(diff.querySelectorAll('.context')).toHaveLength(2);
  });

  it('shows the badge on the row and lists the places on demand', () => {
    const { onopen } = showReviewed();

    expect(byId('blast-badge')!.textContent).toContain('Button used in 3 places');
    expect(byId('blast-sites')).toBeNull();

    click('blast-badge');
    (byId('blast-sites')!.querySelector('button') as HTMLElement).click();

    expect(onopen).toHaveBeenCalledWith({ file: 'src/Home.svelte', line: 3, col: 1 });
  });

  it('has no badge or diff on a plain row', () => {
    show();

    expect(byId('blast-badge')).toBeNull();
    expect(byId('change-stat')).toBeNull();
  });
});
