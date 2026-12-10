import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewKind as Shared, type ViewState } from '../../../packages/share-protocol/src/view';
import { Size } from './sizes';
import { Scheme } from './focus';
import { VIEW_SEND_MS, jumpToPeer, viewSender, viewOfState, type JumpEnv } from './peer-view';
import { ViewKind } from './views';

const here = { route: '/', shown: ViewKind.Editor, focus: null, size: Size.Full, custom: null, scheme: null };

describe('viewOfState', () => {
  it('describes the page being edited', () => {
    expect(viewOfState({ ...here, route: '/pricing', size: Size.Phone, scheme: Scheme.Dark })).toEqual({ route: '/pricing', kind: Shared.Page, size: Size.Phone, scheme: Scheme.Dark });
  });

  it('names the focused component without a local path', () => {
    const focus = { name: 'Card', source: { file: 'src/Card.svelte', line: 1, col: 1 }, index: 0, usage: null };

    expect(viewOfState({ ...here, shown: ViewKind.Focus, focus })).toMatchObject({ kind: Shared.Component, component: { name: 'Card', file: 'src/Card.svelte' } });
  });

  it('carries the width only for a custom size', () => {
    expect(viewOfState({ ...here, size: Size.Custom, custom: 500 }).width).toBe(500);
    expect(viewOfState({ ...here, size: Size.Phone, custom: 500 }).width).toBeUndefined();
  });
});

const envOf = () => {
  const calls: string[] = [];
  const env: JumpEnv = {
    openPage: (route) => calls.push(`page ${route}`),
    openComponent: (c) => calls.push(`component ${c.name}`),
    showCanvas: (kind) => calls.push(`canvas ${kind}`),
    look: (view) => calls.push(`look ${view.size ?? ''}`),
    select: (selection) => calls.push(`select ${selection}`),
    selectOnLoad: (selection) => calls.push(`select-on-load ${selection}`)
  };
  return { env, calls };
};

describe('jumpToPeer', () => {
  it('navigates to their page, then selects once it loads', () => {
    const { env, calls } = envOf();

    jumpToPeer({ selection: 'a.tsx:1:2', view: { route: '/pricing', kind: Shared.Page, size: 'phone' } }, here, env);

    expect(calls).toEqual(['page /pricing', 'look phone', 'select-on-load a.tsx:1:2']);
  });

  it('selects right away when already on their page', () => {
    const { env, calls } = envOf();

    jumpToPeer({ selection: 'a.tsx:1:2', view: { route: '/', kind: Shared.Page } }, here, env);

    expect(calls).toEqual(['look ', 'select a.tsx:1:2']);
  });

  it('opens the component they have in focus', () => {
    const { env, calls } = envOf();

    jumpToPeer({ selection: 'Card.svelte:3:1', view: { route: '/', kind: Shared.Component, component: { name: 'Card', file: 'src/Card.svelte' } } }, here, env);

    expect(calls).toEqual(['component Card', 'look ', 'select-on-load Card.svelte:3:1']);
  });

  it('stays when that component is already in focus', () => {
    const { env, calls } = envOf();
    const focus = { name: 'Card', source: { file: 'src/Card.svelte', line: 1, col: 1 }, index: 0, usage: null };

    jumpToPeer({ selection: 's:1:1', view: { route: '/', kind: Shared.Component, component: { name: 'Card', file: 'src/Card.svelte' } } }, { ...here, shown: ViewKind.Focus, focus }, env);

    expect(calls).toEqual(['look ', 'select s:1:1']);
  });

  it('only selects when the peer sent no view', () => {
    const { env, calls } = envOf();

    jumpToPeer({ selection: 'a.tsx:1:2' }, here, env);

    expect(calls).toEqual(['select a.tsx:1:2']);
  });
});

describe('viewSender', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const view = (route: string): ViewState => ({ route, kind: Shared.Page });

  it('sends the first view, skips repeats and throttles changes', () => {
    const sent: string[] = [];
    const sender = viewSender((v) => sent.push(v.route));

    sender.push(view('/a'));
    sender.push(view('/a'));
    sender.push(view('/b'));
    sender.push(view('/c'));
    expect(sent).toEqual(['/a']);

    vi.advanceTimersByTime(VIEW_SEND_MS);
    expect(sent).toEqual(['/a', '/c']);
  });

  it('sends again after reset', () => {
    const sent: string[] = [];
    const sender = viewSender((v) => sent.push(v.route));
    sender.push(view('/a'));

    vi.advanceTimersByTime(VIEW_SEND_MS);
    sender.reset();
    sender.push(view('/a'));

    expect(sent).toEqual(['/a', '/a']);
  });
});
