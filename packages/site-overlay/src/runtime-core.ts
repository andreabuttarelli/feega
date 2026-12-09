import { CHANNEL, isMessage, Msg, type FromPage } from './messages';
import { mountOverlay } from './overlay';
import { roleOf, textNodesOf } from './page-texts';

type Deps = {
  doc: Document;
  allowed: string[] | null;
  post: (message: FromPage, origin: string) => void;
};

const COOKIE_SECONDS = 31536000;

function setCookie(doc: Document, name: string, value: string) {
  const key = encodeURIComponent(name);
  const base = `${key}=${encodeURIComponent(value)}; path=/; max-age=${COOKIE_SECONDS}`;
  doc.cookie = `${base}; SameSite=None; Secure`;
  if (!doc.cookie.includes(`${key}=`)) {
    doc.cookie = `${base}; SameSite=Lax`;
  }
  doc.location?.reload();
}

export function startRuntime({ doc, allowed, post }: Deps) {
  let origin: string | null = null;
  const tell = (message: Omit<FromPage, 'channel'>) => origin !== null && post({ channel: CHANNEL, ...message } as FromPage, origin);
  const overlay = mountOverlay(doc, { pick: (id) => tell({ msg: Msg.Pick, id }), edit: (id, text) => tell({ msg: Msg.Edit, id, text }) });

  function hear(data: unknown, from: string) {
    if (!isMessage(data) || (allowed && !allowed.includes(from))) {
      return;
    }
    if (data.msg === Msg.Hello) {
      origin = from;
      tell({ msg: Msg.Ready, route: doc.location?.pathname ?? '/', texts: textNodesOf(doc).map((node) => node.data), roles: textNodesOf(doc).map(roleOf) });
      return;
    }
    if (origin !== from) {
      return;
    }
    const handlers = {
      [Msg.Fields]: () => data.msg === Msg.Fields && overlay.load(data.fields),
      [Msg.Draft]: () => data.msg === Msg.Draft && overlay.draft(data.id, data.text),
      [Msg.Reset]: () => data.msg === Msg.Reset && overlay.reset(data.id),
      [Msg.Rebase]: () => data.msg === Msg.Rebase && overlay.rebase(data.id, data.text),
      [Msg.Focus]: () => data.msg === Msg.Focus && overlay.focus(data.id),
      [Msg.Cookie]: () => data.msg === Msg.Cookie && setCookie(doc, data.name, data.value)
    } as Partial<Record<Msg, () => unknown>>;
    handlers[data.msg]?.();
  }

  return { hear, navigate: (route: string) => tell({ msg: Msg.Navigate, route }) };
}
