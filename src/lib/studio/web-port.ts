import { CHANNEL, isMessage, Msg, type ToPage } from '@feega/site-overlay/messages';
import type { OverlayField } from '@feega/site-overlay/overlay';
import type { Edit } from '@feega/site-text/apply';
import type { Field } from '@feega/site-text/fields';
import type { Loaded, Sent, SitePort } from '@feega/cms-ui/port';

type Answer = { status: number; body: Record<string, any> };

export type WebDeps = {
  origin: string;
  call: (path: string, init?: RequestInit) => Promise<Answer>;
  post: (message: ToPage) => void;
  listen: (handler: (data: unknown) => void) => () => void;
  show: (url: string) => void;
  waitMs?: number;
};

const API = '/api/v1/site-edit';
const UNREACHABLE = 'Cannot reach Feega';

const overlayField = ({ id, text, verdict, note }: Field): OverlayField => ({ id, text, verdict, note });

const PAGE_WAIT_MS = 4000;

export function webPort({ origin, call, post, listen, show, waitMs = PAGE_WAIT_MS }: WebDeps): SitePort & { loaded: () => void } {
  let heard: (texts: string[]) => void = () => undefined;
  let texts = Promise.resolve<string[]>([]);
  let ready = false;
  let waiting: Field[] | null = null;
  const send = <M extends Omit<ToPage, 'channel'>>(message: M) => post({ channel: CHANNEL, ...message } as ToPage);
  const query = (extra: Record<string, string> = {}) => new URLSearchParams({ origin, ...extra }).toString();
  const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  function flush() {
    if (ready && waiting) {
      send({ msg: Msg.Fields, fields: waiting.map(overlayField) });
      waiting = null;
    }
  }

  const stop = listen((data) => {
    if (isMessage(data) && data.msg === Msg.Ready) {
      ready = true;
      heard((data as { texts: string[] }).texts);
      flush();
    }
  });
  void stop;

  const subscribe = (pick: (data: Record<string, any>) => void) => listen((data) => isMessage(data) && pick(data as Record<string, any>));

  return {
    async pages() {
      return (await call(`${API}/pages?${query()}`)).body.pages ?? [];
    },
    async fields(route): Promise<Loaded> {
      const found = await texts;
      const { body } = await call(`${API}/page`, json({ origin, route, texts: found }));
      waiting = found.length > 0 ? (body.fields ?? []) : null;
      flush();

      return { fields: body.fields ?? [], preview: body.preview };
    },
    openPage(route) {
      ready = false;
      waiting = null;
      texts = new Promise<string[]>((resolve) => {
        heard = resolve;
        setTimeout(() => resolve([]), waitMs);
      });
      show(`${origin}${route}`);
    },
    loaded: () => send({ msg: Msg.Hello }),
    draft: (id, text) => send({ msg: Msg.Draft, id, text }),
    reset: (id) => send({ msg: Msg.Reset, id }),
    rebase: (id, text) => send({ msg: Msg.Rebase, id, text }),
    focus: (id) => send({ msg: Msg.Focus, id }),
    onPick: (handler) => subscribe((data) => data.msg === Msg.Pick && handler(data.id)),
    onPage: (handler) => subscribe((data) => data.msg === Msg.Navigate && handler(data.route)),
    async send(edits: Edit[]): Promise<Sent> {
      try {
        const { body } = await call(`${API}/commit`, json({ origin, edits }));

        return body.ok ? { ok: true, sha: body.sha } : { ok: false, error: body.error ?? UNREACHABLE };
      } catch {
        return { ok: false, error: UNREACHABLE };
      }
    }
  };
}
