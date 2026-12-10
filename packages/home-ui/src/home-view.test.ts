// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { Stack } from '../../../cli/lib/scaffold/stacks';
import { Template } from '../../../cli/lib/scaffold/templates';
import { FolderEntry, HomeAction, type HomeHost, type HomeRow } from './host';
import { dashboardView, emptyDraft, newProjectView, type HomeNav } from './home-view';

const local: HomeRow = { name: 'app-a', framework: 'vite', dir: '/Users/me/code/app-a', at: 0, projectId: null, action: HomeAction.OpenLocal, browserUrl: null, cloneUrl: null, lines: [], active: false };
const away: HomeRow = { ...local, name: 'shop', dir: null, projectId: 'p1', action: HomeAction.OpenInBrowser };

const hostOf = (): HomeHost => ({
  open: vi.fn(async () => undefined),
  pickFolder: vi.fn(async () => undefined),
  pickParent: vi.fn(async () => '/picked'),
  create: vi.fn(async () => undefined),
  openInBrowser: vi.fn(async () => undefined),
  clone: vi.fn(async () => undefined)
});

const nav = (): HomeNav => ({ newProject: vi.fn(), home: vi.fn() });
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
