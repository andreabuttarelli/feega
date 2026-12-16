// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { Stack } from '../../../cli/lib/scaffold/stacks';
import { Template } from '../../../cli/lib/scaffold/templates';
import { FolderEntry, HomeAction, type HomeHost, type HomeRow } from './host';
import { dashboardView, emptyDraft, migrateView, newProjectView, type HomeNav } from './home-view';

const local: HomeRow = { name: 'app-a', framework: 'vite', dir: '/Users/me/code/app-a', at: 0, projectId: null, action: HomeAction.OpenLocal, browserUrl: null, cloneUrl: null, lines: [], active: false };
const away: HomeRow = { ...local, name: 'shop', dir: null, projectId: 'p1', action: HomeAction.OpenInBrowser };

const hostOf = (): HomeHost => ({
  open: vi.fn(async () => undefined),
  pickFolder: vi.fn(async () => undefined),
  pickParent: vi.fn(async () => '/picked'),
  create: vi.fn(async () => undefined),
  openInBrowser: vi.fn(async () => undefined),
  clone: vi.fn(async () => undefined),
  migrate: vi.fn(async () => undefined)
});

const nav = (): HomeNav => ({ newProject: vi.fn(), migrate: vi.fn(), home: vi.fn() });
const OPTIONS = { kicker: 'feega desktop', lead: null, folder: FolderEntry.Native };
const model = (rows: HomeRow[]) => ({ rows, documents: '/Users/me/Documents' });
const click = (root: HTMLElement, selector: string, index = 0) => (root.querySelectorAll(selector)[index] as HTMLElement).click();

describe('the home dashboard talks to its host', () => {
  it('opens a local project through the port', () => {
    const host = hostOf();
    const root = dashboardView(model([local]), host, nav(), OPTIONS).build();

    click(root, '.card:not(.open):not(.account)');

    expect(host.open).toHaveBeenCalledWith('/Users/me/code/app-a');
  });

  it('opens and clones an account project through the port', () => {
    const host = hostOf();
    const root = dashboardView(model([away]), host, nav(), OPTIONS).build();

    click(root, '.row-action', 0);
    click(root, '.row-action', 1);

    expect(host.openInBrowser).toHaveBeenCalledWith('p1');
    expect(host.clone).toHaveBeenCalledWith('p1');
  });

  it('asks the host to pick a folder when the entry is native', () => {
    const host = hostOf();
    const root = dashboardView(model([]), host, nav(), OPTIONS).build();

    click(root, '.card.open:not(.new)');

    expect(host.pickFolder).toHaveBeenCalled();
  });

  it('opens a typed path when the entry is typed', () => {
    const host = hostOf();
    const root = dashboardView(model([]), host, nav(), { ...OPTIONS, folder: FolderEntry.Typed }).build();
    const input = root.querySelector('input') as HTMLInputElement;

    input.value = '~/code/app-a';
    click(root, '.card.open .pill');

    expect(host.open).toHaveBeenCalledWith('~/code/app-a');
    expect(host.pickFolder).not.toHaveBeenCalled();
  });

  it('shows the lead line only when given one', () => {
    const lead = 'Feega edits your web app visually and writes the changes to your code.';

    expect(dashboardView(model([]), hostOf(), nav(), { ...OPTIONS, lead }).build().textContent).toContain(lead);
    expect(dashboardView(model([]), hostOf(), nav(), OPTIONS).build().textContent).not.toContain('Feega edits');
  });

  it('goes to the new project form from its card', () => {
    const navigation = nav();
    const root = dashboardView(model([]), hostOf(), navigation, OPTIONS).build();

    click(root, '.card.new');

    expect(navigation.newProject).toHaveBeenCalled();
  });
});

describe('the new project form talks to its host', () => {
  it('creates with the draft and goes home', async () => {
    const host = hostOf();
    const navigation = nav();
    const draft = { ...emptyDraft(), name: 'my-site', stack: Stack.Next, template: Template.Landing };
    const root = newProjectView(model([]), host, navigation, OPTIONS, draft, () => undefined).build();

    click(root, '.pill.primary');

    expect(host.create).toHaveBeenCalledWith({ parent: '/Users/me/Documents', name: 'my-site', stack: Stack.Next, template: Template.Landing });
    await vi.waitFor(() => expect(navigation.home).toHaveBeenCalled());
  });

  it('takes the parent folder from a typed input when typed', () => {
    const host = hostOf();
    const draft = { ...emptyDraft(), name: 'my-site' };
    const root = newProjectView(model([]), host, nav(), { ...OPTIONS, folder: FolderEntry.Typed }, draft, () => undefined).build();
    const parent = root.querySelector('input[data-field="parent"]') as HTMLInputElement;

    parent.value = '/work';
    parent.dispatchEvent(new Event('input'));
    click(root, '.pill.primary');

    expect(host.create).toHaveBeenCalledWith(expect.objectContaining({ parent: '/work' }));
  });
});

describe('migrating from Figma Sites', () => {
  it('offers a chip above the two start boxes, with and without projects', () => {
    for (const rows of [[], [local]]) {
      const navigation = nav();
      const root = dashboardView(model(rows), hostOf(), navigation, OPTIONS).build();
      const chip = root.querySelector('.chip.migrate') as HTMLElement;
      const starts = root.querySelector('.starts') as HTMLElement;

      expect(chip.textContent).toContain('Figma Sites user?');
      expect(chip.querySelector('svg')).not.toBeNull();
      expect(chip.compareDocumentPosition(starts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(starts.querySelector('.migrate')).toBeNull();

      chip.click();

      expect(navigation.migrate).toHaveBeenCalled();
    }
  });

  it('asks the host to import the typed address into the chosen folder', () => {
    const host = hostOf();
    const draft = emptyDraft();
    const root = migrateView(model([]), host, nav(), { ...OPTIONS, folder: FolderEntry.Typed }, draft, () => undefined).build();
    const url = root.querySelector('[data-field="url"]') as HTMLInputElement;
    const parent = root.querySelector('[data-field="parent"]') as HTMLInputElement;
    url.value = 'simon.figma.site';
    url.dispatchEvent(new Event('input'));
    parent.value = '/work';
    parent.dispatchEvent(new Event('input'));

    click(root, '.pill.primary');

    expect(host.migrate).toHaveBeenCalledWith({ url: 'https://simon.figma.site/', parent: '/work' });
  });

  it('does not import an address that is not a site', () => {
    const host = hostOf();
    const root = migrateView(model([]), host, nav(), OPTIONS, emptyDraft(), () => undefined).build();
    (root.querySelector('[data-field="url"]') as HTMLInputElement).value = 'nope';

    click(root, '.pill.primary');

    expect(host.migrate).not.toHaveBeenCalled();
  });

  it('picks the folder through the host when the entry is native', async () => {
    const host = hostOf();
    const draft = emptyDraft();
    const rerender = vi.fn();
    const root = migrateView(model([]), host, nav(), OPTIONS, draft, rerender).build();

    click(root, '.pill.outline.small');
    await Promise.resolve();
    await Promise.resolve();

    expect(draft.parent).toBe('/picked');
  });
});
