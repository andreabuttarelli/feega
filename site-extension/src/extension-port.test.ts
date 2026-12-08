import { describe, expect, it } from 'vitest';
import { Verdict } from '@feega/site-text/match';
import { Preview } from '@feega/cms-ui/port';
import { extensionPort } from './extension-port';
import { Ask } from './protocol';

const ORIGIN = 'https://cliente.com';
const FIELD = { id: 'f0', text: 'Hi', verdict: Verdict.Editable, places: [], note: '' };

function setup(background: Record<string, unknown> = {}, content: Record<string, unknown> = {}) {
  const toTab: Record<string, unknown>[] = [];
  const toBackground: Record<string, unknown>[] = [];
  const navigated: string[] = [];
  const picks: ((id: string) => void)[] = [];
  const moves: ((route: string) => void)[] = [];
  const port = extensionPort({
    origin: ORIGIN,
    askBackground: async (request) => (toBackground.push(request), background[request.ask as string] as never),
    askTab: async (request) => (toTab.push(request), (content[request.ask as string] ?? { ok: true }) as never),
    navigate: async (url) => void navigated.push(url),
    onPick: (handler) => (picks.push(handler), () => undefined),
    onNavigated: (handler) => (moves.push(handler), () => undefined)
  });

  return { port, toTab, toBackground, navigated, picks, moves };
}

describe('extensionPort', () => {
  it('lists the pages of the origin through the background', async () => {
    const { port, toBackground } = setup({ [Ask.Pages]: { ok: true, pages: ['/', '/about'] } });

    expect(await port.pages()).toEqual(['/', '/about']);
    expect(toBackground).toEqual([{ ask: Ask.Pages, origin: ORIGIN }]);
  });

  it('reads the fields from the live page, a live preview by definition', async () => {
    const { port } = setup({}, { [Ask.Fields]: { ok: true, route: '/', fields: [FIELD] } });

    expect(await port.fields('/')).toEqual({ fields: [FIELD], preview: Preview.Live });
  });

  it('opens another page by navigating the tab, then reads its fields', async () => {
    const { port, navigated } = setup({}, { [Ask.Fields]: { ok: true, route: '/about', fields: [FIELD] } });

    port.openPage('/about');
    const loaded = await port.fields('/about');

    expect(navigated).toEqual([`${ORIGIN}/about`]);
    expect(loaded.fields).toEqual([FIELD]);
  });

  it('forwards drafts and focus to the page', () => {
    const { port, toTab } = setup();

    port.draft('f0', 'Yo');
    port.reset('f0');
    port.rebase('f0', 'Yo');
    port.focus('f0');

    expect(toTab.map((message) => message.ask)).toEqual([Ask.Draft, Ask.Reset, Ask.Rebase, Ask.Focus]);
  });

  it('tells the panel which text was clicked on the page and which page the tab moved to', () => {
    const { port, picks, moves } = setup();
    const got: string[] = [];
    port.onPick((id) => got.push(`pick:${id}`));
    port.onPage((route) => got.push(`page:${route}`));

    picks.forEach((handler) => handler('f2'));
    moves.forEach((handler) => handler('/team'));

    expect(got).toEqual(['pick:f2', 'page:/team']);
  });

  it('sends the edits through the background and reports the commit or the refusal', async () => {
    const { port, toBackground } = setup({ [Ask.Commit]: { ok: true, sha: 'abc1234' } });

    expect(await port.send([{ file: 'a', before: 'x', after: 'y', occurrence: 0 }])).toEqual({ ok: true, sha: 'abc1234' });
    expect(toBackground[0]).toMatchObject({ ask: Ask.Commit, origin: ORIGIN });

    const refused = setup({ [Ask.Commit]: { ok: false, error: 'The text changed' } });
    expect(await refused.port.send([])).toEqual({ ok: false, error: 'The text changed' });
  });

  it('says why the fields could not be read', async () => {
    const { port } = setup({}, { [Ask.Fields]: { ok: false, error: 'Your agency has not connected GitHub' } });

    await expect(port.fields('/')).rejects.toThrow('Your agency has not connected GitHub');
  });
});
