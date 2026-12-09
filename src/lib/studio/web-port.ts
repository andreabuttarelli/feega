import { CHANNEL, isMessage, Msg, type ToPage } from '@feega/site-overlay/messages';
import type { TextRole } from '@feega/site-overlay/page-texts';
import type { OverlayField } from '@feega/site-overlay/overlay';
import type { Field } from '@feega/site-text/fields';
import { Surface } from '@feega/site-text/service';
import { seoOriginal, seoTextOf } from '@feega/site-text/seo/drafts';
import { KEYS } from '@feega/site-text/seo/model';
import type { CollectionsPort } from '@feega/cms-ui/collections/port';
import type { CollectionView } from '@feega/md-collections/types';
import type { Decision, Done, Loaded, Saved, Scheduled, Sent, SitePort, ViewItem, ViewRows } from '@feega/cms-ui/port';

type Answer = { status: number; body: Record<string, any> };

export type WebDeps = {
  origin: string;
  call: (path: string, init?: RequestInit) => Promise<Answer>;
  post: (message: ToPage) => void;
  listen: (handler: (data: unknown) => void) => () => void;
  show: (url: string) => void;
  waitMs?: number;
  surface?: Surface;
};

const API = '/api/v1/site-edit';
const UNREACHABLE = 'Cannot reach Feega';

const overlayField = ({ id, text, verdict, note, template }: Field): OverlayField => ({ id, text, verdict, note, inline: template === undefined });

const PAGE_WAIT_MS = 4000;

type Heard = { texts: string[]; roles: TextRole[] };

export type StudioPort = SitePort & { loaded: () => void; follow: (route: string) => void; at: () => string };

export function webPort({ origin, call, post, listen, show, waitMs = PAGE_WAIT_MS, surface = Surface.Studio }: WebDeps): StudioPort {
  let heard: (page: Heard) => void = () => undefined;
  let texts = Promise.resolve<Heard>({ texts: [], roles: [] });
  let ready = false;
  let waiting: Field[] | null = null;
  const moves = new Set<(route: string) => void>();
  let current = '/';
  const send = <M extends Omit<ToPage, 'channel'>>(message: M) => post({ channel: CHANNEL, ...message } as ToPage);
  const query = (extra: Record<string, string> = {}) => new URLSearchParams({ origin, ...extra }).toString();
  const json = (body: unknown, method = 'POST'): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const settled = async (run: () => Promise<Answer>): Promise<Done> => {
    try {
      const { body } = await run();

      return body.ok ? { ok: true } : { ok: false, error: body.error ?? UNREACHABLE };
    } catch {
      return { ok: false, error: UNREACHABLE };
    }
  };

  function flush() {
    if (ready && waiting) {
      send({ msg: Msg.Fields, fields: waiting.map(overlayField) });
      waiting = null;
    }
  }

  const stop = listen((data) => {
    if (isMessage(data) && data.msg === Msg.Ready) {
      ready = true;
      heard({ texts: (data as { texts: string[] }).texts, roles: (data as { roles?: TextRole[] }).roles ?? [] });
      flush();
    }
  });
  void stop;

  function expectTexts() {
    ready = false;
    waiting = null;
    texts = new Promise<Heard>((resolve) => {
      heard = resolve;
      setTimeout(() => resolve({ texts: [], roles: [] }), waitMs);
    });
  }

  const listWatchers = new Set<(list: CollectionView[]) => void>();
  const pendingWatchers = new Set<(count: number) => void>();
  const pending = (count: number) => pendingWatchers.forEach((handler) => handler(count));

  async function loadCollections() {
    try {
      const { body } = await call(`${API}/collections?${query()}`);
      const list: CollectionView[] = body.collections ?? [];
      listWatchers.forEach((handler) => handler(list));
      pending(body.pending ?? 0);
    } catch {
      listWatchers.forEach((handler) => handler([]));
    }
  }

  const collections: CollectionsPort = {
    watch(handler) {
      listWatchers.add(handler);

      return () => listWatchers.delete(handler);
    },
    watchPending(handler) {
      pendingWatchers.add(handler);

      return () => pendingWatchers.delete(handler);
    },
    refresh: () => void loadCollections(),
    async read(path) {
      const { body } = await call(`${API}/collections/entry?${query({ path })}`);
      if (!body.ok) {
        throw new Error(body.error ?? UNREACHABLE);
      }

      return body.text;
    },
    async save(path, text) {
      try {
        const { body } = await call(`${API}/collections/entry`, json({ origin, path, text }, 'PUT'));
        body.ok && typeof body.pending === 'number' && pending(body.pending);

        return body.ok ? { ok: true } : { ok: false, error: body.error ?? UNREACHABLE };
      } catch {
        return { ok: false, error: UNREACHABLE };
      }
    },
    async create(collection, title) {
      try {
        const { body } = await call(`${API}/collections`, json({ origin, collection, title }));
        body.ok && typeof body.pending === 'number' && pending(body.pending);

        return body.ok ? { ok: true, path: body.path, text: body.text } : { ok: false, error: body.error ?? UNREACHABLE };
      } catch {
        return { ok: false, error: UNREACHABLE };
      }
    },
    remove: (path) => settled(() => call(`${API}/collections/entry`, json({ origin, path }, 'DELETE')))
  };

  const subscribe = (pick: (data: Record<string, any>) => void) => listen((data) => isMessage(data) && pick(data as Record<string, any>));

  return {
    collections,
    previewBase: origin,
    async pages() {
      return (await call(`${API}/pages?${query()}`)).body.pages ?? [];
    },
    async fields(route): Promise<Loaded> {
      const found = await texts;
      const { body } = await call(`${API}/page`, json({ origin, route, texts: found.texts }));
      waiting = found.texts.length > 0 ? (body.fields ?? []) : null;
      flush();

      return { fields: body.fields ?? [], preview: body.preview, i18n: body.i18n ?? null, seo: body.seo ?? null, roles: found.roles };
    },
    openPage(route) {
      current = route;
      expectTexts();
      show(`${origin}${route}`);
    },
    setCookie: (name, value) => send({ msg: Msg.Cookie, name, value }),
    at: () => current,
    follow(route) {
      current = route;
      expectTexts();
      moves.forEach((handler) => handler(route));
    },
    loaded: () => send({ msg: Msg.Hello }),
    draft: (id, text) => send({ msg: Msg.Draft, id, text }),
    reset: (id) => send({ msg: Msg.Reset, id }),
    rebase: (id, text) => send({ msg: Msg.Rebase, id, text }),
    focus: (id) => send({ msg: Msg.Focus, id }),
    onPick: (handler) => subscribe((data) => data.msg === Msg.Pick && handler(data.id)),
    onEdit: (handler) => subscribe((data) => data.msg === Msg.Edit && handler(data.id, data.text)),
    onPage(handler) {
      moves.add(handler);
      const stop = subscribe((data) => data.msg === Msg.Navigate && handler(data.route));

      return () => {
        moves.delete(handler);
        stop();
      };
    },
    async drafts(): Promise<Saved[]> {
      return (await call(`${API}/drafts?${query()}`)).body.drafts ?? [];
    },
    saveDraft: (route, original, text) => settled(() => call(`${API}/drafts`, json({ origin, route, original, text }, 'PUT'))),
    async saveSeo(route, changes): Promise<Done> {
      for (const key of KEYS.filter((one) => changes[one] !== undefined)) {
        const done = await settled(() => call(`${API}/drafts`, json({ origin, route, original: seoOriginal(key), text: seoTextOf(changes[key]!) }, 'PUT')));
        if (!done.ok) {
          return done;
        }
      }

      return { ok: true };
    },
    async publish(routes): Promise<Sent> {
      try {
        const { body } = await call(`${API}/publish`, json({ origin, routes, surface }));

        return body.ok ? { ok: true, sha: body.sha ?? '' } : { ok: false, error: body.error ?? UNREACHABLE };
      } catch {
        return { ok: false, error: UNREACHABLE };
      }
    },
    async reviewer(): Promise<boolean> {
      return (await call(`${API}/drafts?${query()}`)).body.reviewer === true;
    },
    review: (decision: Decision) => settled(() => call(`${API}/review`, json({ origin, decision, surface }))),
    schedule: (runAt) => settled(() => call(`${API}/schedules`, json({ origin, runAt, surface }))),
    async schedules(): Promise<Scheduled[]> {
      return (await call(`${API}/schedules?${query()}`)).body.schedules ?? [];
    },
    changeSchedule: (id, runAt) => settled(() => call(`${API}/schedules`, json({ origin, id, runAt }, 'PATCH'))),
    async views(): Promise<ViewItem[]> {
      return (await call(`${API}/views?${query()}`)).body.views ?? [];
    },
    async readView(id): Promise<ViewRows> {
      const { body } = await call(`${API}/views`, json({ origin, id }));
      const result = body.result ?? {};

      return { title: result.title ?? id, rows: result.rows ?? [], total: result.total ?? 0, error: result.error ?? (body.ok === false ? body.error : undefined) };
    }
  };
}
