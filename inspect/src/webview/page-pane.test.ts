import { expect, it } from 'vitest';
import { AgentAsk, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { ChatSide, Drop, freshLayout, joined, openViews } from './pane-layout';
import { Copy, framesOf, paneVoice, saysTheSame } from './page-pane';

const canvas = (tab: string) => tab !== 'flows';
const pages = ['home', 'about', 'theme'].reduce((now, tab, at) => (at === 0 ? now : joined(now, tab, 'home', Drop.Right)), freshLayout('home', ChatSide.Left));

it('gives the pages beside the live one a copy of their own, up to the limit', () => {
  expect(framesOf(openViews(joined(pages, 'flows', 'home', Drop.Below)), canvas, 'home')).toHaveLength(1);
  expect(framesOf(openViews(pages), canvas, 'gone')).toEqual([]);
  expect(framesOf(openViews(freshLayout('home')), canvas, 'home')).toEqual([]);
});

it('keeps the page and selection of the pane in use while another one loads', () => {
  const sent: HostMessage[] = [];
  const main = paneVoice(Copy.Main, (message) => sent.push(message));
  const pane = paneVoice(Copy.Pane, (message) => sent.push(message));
  const selected = (at: string | null) => ({ kind: ToHost.Selected, at }) as unknown as HostMessage;

  main.send(selected('a'));
  pane.send(selected(null));
  pane.send({ kind: ToHost.Context, text: 'page b' } as HostMessage);
  expect(sent).toEqual([selected('a')]);

  main.quiet(true);
  pane.quiet(false);
  main.send(selected(null));
  expect(sent.slice(1)).toEqual([selected(null), { kind: ToHost.Context, text: 'page b' }]);
});

it('lets only the pane in use answer Feego', () => {
  const ask = { kind: ToView.AgentAsk, id: 1, ask: AgentAsk.Context, selection: false } as unknown as ViewMessage;
  const show = { kind: ToView.Show } as ViewMessage;
  const main = paneVoice(Copy.Main, () => undefined);
  const pane = paneVoice(Copy.Pane, () => undefined);

  expect([main.hears(ask), pane.hears(ask), main.hears(show), pane.hears(show)]).toEqual([true, false, true, false]);
  main.quiet(true);
  pane.quiet(false);
  expect([main.hears(ask), pane.hears(ask), main.hears(show), pane.hears(show)]).toEqual([false, true, true, false]);
});

it('knows an app message that repeats the last one', () => {
  const app = { kind: ToView.App, url: 'http://a', project: 'site', route: '/', prefs: { size: 'desktop' } } as unknown as ViewMessage;

  expect(saysTheSame(app, { ...app, prefs: null } as ViewMessage)).toBe(true);
  expect(saysTheSame(app, { ...app, route: '/about' } as ViewMessage)).toBe(false);
  expect(saysTheSame(null, app)).toBe(false);
});
