import { ViewKind as Shared, sameView, type ViewComponent, type ViewState } from '../../../packages/share-protocol/src/view';
import type { Focus } from './focus';
import { Size } from './sizes';
import { ViewKind } from './views';

export const VIEW_SEND_MS = 100;

const SHARED_KIND: Record<ViewKind, Shared> = {
  [ViewKind.Editor]: Shared.Page,
  [ViewKind.Focus]: Shared.Component,
  [ViewKind.PagesCanvas]: Shared.PagesCanvas,
  [ViewKind.ComponentsCanvas]: Shared.ComponentsCanvas
};

export type Here = { route: string; shown: ViewKind; focus: Focus | null; size: Size; custom: number | null; scheme: string | null };

export function viewOfState({ route, shown, focus, size, custom, scheme }: Here): ViewState {
  const kind = SHARED_KIND[shown];
  const component = kind === Shared.Component && focus ? { name: focus.name, file: focus.source.file } : undefined;
  const optional = { component, size, width: size === Size.Custom ? (custom ?? undefined) : undefined, scheme: scheme ?? undefined };
  const kept = Object.entries(optional).filter(([, value]) => value !== undefined);

  return { route, kind, ...Object.fromEntries(kept) };
}

export type JumpEnv = {
  openPage: (route: string) => void;
  openComponent: (component: ViewComponent) => void;
  showCanvas: (kind: Shared.PagesCanvas | Shared.ComponentsCanvas) => void;
  look: (view: ViewState) => void;
  select: (selection: string) => void;
  selectOnLoad: (selection: string) => void;
};

enum Settle {
  Now = 'now',
  OnLoad = 'on-load'
}

const sameComponent = (view: ViewState, here: Here) => here.shown === ViewKind.Focus && here.focus?.name === view.component?.name && here.focus?.source.file === view.component?.file;

const OPEN: Record<Shared, (view: ViewState, here: Here, env: JumpEnv) => Settle> = {
  [Shared.Page]: (view, here, env) => {
    if (here.shown === ViewKind.Editor && here.route === view.route) {
      return Settle.Now;
    }
    env.openPage(view.route);
    return Settle.OnLoad;
  },
  [Shared.Component]: (view, here, env) => {
    if (!view.component || sameComponent(view, here)) {
      return Settle.Now;
    }
    env.openComponent(view.component);
    return Settle.OnLoad;
  },
  [Shared.PagesCanvas]: (_view, _here, env) => (env.showCanvas(Shared.PagesCanvas), Settle.Now),
  [Shared.ComponentsCanvas]: (_view, _here, env) => (env.showCanvas(Shared.ComponentsCanvas), Settle.Now)
};

const SELECT: Record<Settle, keyof Pick<JumpEnv, 'select' | 'selectOnLoad'>> = { [Settle.Now]: 'select', [Settle.OnLoad]: 'selectOnLoad' };

export function jumpToPeer(peer: { selection?: string; view?: ViewState }, here: Here, env: JumpEnv) {
  const { view, selection } = peer;
  const settle = view ? OPEN[view.kind](view, here, env) : Settle.Now;
  view && env.look(view);
  selection && env[SELECT[settle]](selection);
}

export function viewSender(send: (view: ViewState) => void) {
  let last: ViewState | undefined;
  let lastAt = -Infinity;
  let waiting: ViewState | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    timer = undefined;
    if (!waiting) {
      return;
    }
    last = waiting;
    waiting = null;
    lastAt = Date.now();
    send(last);
  };

  return {
    push(view: ViewState) {
      if (sameView(waiting ?? last, view)) {
        return;
      }
      waiting = view;
      const wait = Math.max(0, lastAt + VIEW_SEND_MS - Date.now());
      if (wait === 0) {
        clearTimeout(timer);
        flush();
        return;
      }
      timer ??= setTimeout(flush, wait);
    },
    reset() {
      last = undefined;
    }
  };
}
