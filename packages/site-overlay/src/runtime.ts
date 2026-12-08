import { CHANNEL, isMessage, Msg, type FromPage } from './messages';
import { mountOverlay } from './overlay';

const tell = (message: Omit<FromPage, 'channel'>) => parent.postMessage({ channel: CHANNEL, ...message }, '*');

function start() {
  const overlay = mountOverlay(document, { pick: (id) => tell({ msg: Msg.Pick, id }) });

  window.addEventListener('message', ({ source, data }) => {
    if (source !== parent || !isMessage(data)) {
      return;
    }
    const handlers = {
      [Msg.Fields]: () => data.msg === Msg.Fields && overlay.load(data.fields),
      [Msg.Draft]: () => data.msg === Msg.Draft && overlay.draft(data.id, data.text),
      [Msg.Reset]: () => data.msg === Msg.Reset && overlay.reset(data.id),
      [Msg.Rebase]: () => data.msg === Msg.Rebase && overlay.rebase(data.id, data.text),
      [Msg.Focus]: () => data.msg === Msg.Focus && overlay.focus(data.id)
    } as Partial<Record<Msg, () => unknown>>;
    handlers[data.msg]?.();
  });

  document.addEventListener(
    'click',
    (event) => {
      const link = (event.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || event.defaultPrevented || link.origin !== location.origin) {
        return;
      }
      event.preventDefault();
      tell({ msg: Msg.Navigate, route: link.pathname });
    },
    false
  );

  tell({ msg: Msg.Ready });
}

document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
