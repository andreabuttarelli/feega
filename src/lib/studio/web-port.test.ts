import { describe, expect, it } from 'vitest';
import { CHANNEL, Msg } from '@feega/site-overlay/messages';
import { Verdict } from '@feega/site-text/match';
import { Preview } from '@feega/cms-ui/port';
import { webPort } from './web-port';

const ORIGIN = 'https://cliente.com';
const FIELD = { id: 'f0', text: 'Hi', verdict: Verdict.Editable, places: [{ file: 'a.html', occurrence: 0 }], note: '' };

function setup(answers: Record<string, unknown>) {
  const posted: Record<string, unknown>[] = [];
  const handlers: ((data: unknown) => void)[] = [];
  const previews: string[] = [];
  const calls: string[] = [];
  const port = webPort({
    origin: ORIGIN,
    call: async (path, init) => (calls.push(`${init?.method ?? 'GET'} ${path}`), { status: 200, body: answers[path.split('?')[0]] as never }),
    post: (message) => posted.push(message as never),
    listen: (handler) => (handlers.push(handler), () => handlers.splice(handlers.indexOf(handler), 1)),
    show: (url) => previews.push(url),
    waitMs: 20
  });
  const hear = (message: Record<string, unknown>) => handlers.forEach((handler) => handler({ channel: CHANNEL, ...message }));

  return { port, posted, previews, calls, hear };
}

describe('webPort', () => {
  it('lists the pages of the origin', async () => {
    const { port } = setup({ '/api/v1/site-edit/pages': { pages: ['/', '/about'] } });

    expect(await port.pages()).toEqual(['/', '/about']);
  });

  it('shows the live page, greets it, and matches the texts it reports', async () => {
    const { port, previews, posted, calls, hear } = setup({ '/api/v1/site-edit/page': { fields: [FIELD], preview: 'live' } });

    port.openPage('/about');
    port.loaded();
    hear({ msg: Msg.Ready, route: '/about', texts: ['Hi'] });
    const loaded = await port.fields('/about');

    expect(previews).toEqual([`${ORIGIN}/about`]);
    expect(posted[0]).toEqual({ channel: CHANNEL, msg: Msg.Hello });
    expect(calls).toEqual(['POST /api/v1/site-edit/page']);
    expect(loaded).toEqual({ fields: [FIELD], preview: Preview.Live });
    expect(posted[1]).toEqual({ channel: CHANNEL, msg: Msg.Fields, fields: [{ id: 'f0', text: 'Hi', verdict: Verdict.Editable, note: '' }] });
  });

  it('falls back to the repo texts when the page never answers, because the script is not installed', async () => {
    const { port, posted } = setup({ '/api/v1/site-edit/page': { fields: [FIELD], preview: 'unavailable' } });

    port.openPage('/');
    const loaded = await port.fields('/');

    expect(loaded.preview).toBe(Preview.Unavailable);
    expect(posted.filter((message) => message.msg === Msg.Fields)).toEqual([]);
  });

  it('forwards drafts, resets, rebases and focus to the page', async () => {
    const { port, posted } = setup({});

    port.draft('f0', 'Yo');
    port.reset('f0');
    port.rebase('f0', 'Yo');
    port.focus('f0');

    expect(posted.map((message) => message.msg)).toEqual([Msg.Draft, Msg.Reset, Msg.Rebase, Msg.Focus]);
  });

  it('tells the panel which field was clicked and which link was followed', () => {
    const { port, hear } = setup({});
    const picked: string[] = [];
    const moved: string[] = [];
    port.onPick((id) => picked.push(id));
    port.onPage((route) => moved.push(route));

    hear({ msg: Msg.Pick, id: 'f3' });
    hear({ msg: Msg.Navigate, route: '/team' });

    expect(picked).toEqual(['f3']);
    expect(moved).toEqual(['/team']);
  });

  it('sends the edits for the origin and returns the commit', async () => {
    const { port, calls } = setup({ '/api/v1/site-edit/commit': { ok: true, sha: 'abc1234' } });

    expect(await port.send([{ file: 'a', before: 'x', after: 'y', occurrence: 0 }])).toEqual({ ok: true, sha: 'abc1234' });
    expect(calls).toEqual(['POST /api/v1/site-edit/commit']);
  });

  it('turns a refusal into its message', async () => {
    const { port } = setup({ '/api/v1/site-edit/commit': { ok: false, error: 'The text changed in the repo since the site was deployed' } });

    expect(await port.send([])).toEqual({ ok: false, error: 'The text changed in the repo since the site was deployed' });
  });
});
