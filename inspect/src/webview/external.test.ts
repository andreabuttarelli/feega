import { describe, expect, it } from 'vitest';
import { OpensIn, ToHost, type HostMessage } from '../messages';
import { SUPPORT_ITEMS, SupportItem } from '../support';
import { OPENS_IN, Surface, externalOf, surfaceOf } from './external';

const VISITOR = { kind: 'member', role: 'editor', url: 'https://x' } as never;

function setup(surface: Surface) {
  const sent: HostMessage[] = [];
  const opened: string[] = [];
  const copied: string[] = [];
  const external = externalOf(surface, { toHost: (m) => void sent.push(m), open: (url) => void opened.push(url), copy: (text) => void copied.push(text) });
  return { external, sent, opened, copied };
}

describe('surfaceOf', () => {
  it('cloud wins, then visitor, else local', () => {
    expect(surfaceOf({ inCloud: true })).toBe(Surface.Cloud);
    expect(surfaceOf({ inCloud: false, visitor: VISITOR })).toBe(Surface.Visitor);
    expect(surfaceOf({ inCloud: false })).toBe(Surface.Local);
  });
});

describe('who opens an external link', () => {
  it('the host on local surfaces, the webview where the host has no browser', () => {
    expect(OPENS_IN).toEqual({ [Surface.Local]: OpensIn.Host, [Surface.Cloud]: OpensIn.Webview, [Surface.Visitor]: OpensIn.Webview });
  });
});

describe('link', () => {
  it('asks the host to open it on a local surface', () => {
    const t = setup(Surface.Local);
    t.external.link('https://docs.feega.app');
    expect(t.sent).toEqual([{ kind: ToHost.External, url: 'https://docs.feega.app' }]);
    expect(t.opened).toEqual([]);
  });

  it.each([Surface.Cloud, Surface.Visitor])('opens it in the webview itself on %s and never asks the host', (surface) => {
    const t = setup(surface);
    t.external.link('https://docs.feega.app');
    expect(t.opened).toEqual(['https://docs.feega.app']);
    expect(t.sent).toEqual([]);
  });
});

describe('support', () => {
  const star = SUPPORT_ITEMS.find((i) => i.id === SupportItem.Star)!;
  const share = SUPPORT_ITEMS.find((i) => i.id === SupportItem.Share)!;

  it('leaves everything to the host on a local surface', () => {
    const t = setup(Surface.Local);
    t.external.support(SupportItem.Star);
    expect(t.sent).toEqual([{ kind: ToHost.Support, item: SupportItem.Star }]);
    expect(t.opened).toEqual([]);
  });

  it('opens the url in the webview and tells the host it was done there', () => {
    const t = setup(Surface.Cloud);
    t.external.support(SupportItem.Star);
    expect(t.opened).toEqual([star.url]);
    expect(t.sent).toEqual([{ kind: ToHost.Support, item: SupportItem.Star, by: OpensIn.Webview }]);
  });

  it('copies the share text in the webview', () => {
    const t = setup(Surface.Visitor);
    t.external.support(SupportItem.Share);
    expect(t.copied).toEqual([share.text]);
    expect(t.opened).toEqual([]);
    expect(t.sent).toEqual([{ kind: ToHost.Support, item: SupportItem.Share, by: OpensIn.Webview }]);
  });
});

describe('page', () => {
  it('opens the known url in the webview where the host has no browser', () => {
    const t = setup(Surface.Cloud);
    t.external.page('https://oh.feega.app/app/team', { kind: ToHost.ManageTeam });
    expect(t.opened).toEqual(['https://oh.feega.app/app/team']);
    expect(t.sent).toEqual([]);
  });

  it('asks the host on a local surface, or when the url is not known yet', () => {
    const local = setup(Surface.Local);
    local.external.page('https://oh.feega.app/app/team', { kind: ToHost.ManageTeam });
    const unknown = setup(Surface.Cloud);
    unknown.external.page(null, { kind: ToHost.ManageTeam });
    expect(local.sent).toEqual([{ kind: ToHost.ManageTeam }]);
    expect(unknown.sent).toEqual([{ kind: ToHost.ManageTeam }]);
    expect(local.opened).toEqual([]);
  });
});
