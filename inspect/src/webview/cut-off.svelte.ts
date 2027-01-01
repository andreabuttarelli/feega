import { isSid } from '../../../packages/share-protocol/src/sid';
import { app } from './app-mode';
import { cloudWork } from './cloud-work-state.svelte';
import { hostIdOf } from './host-key';
import { link, onLinkState, type SocketLink } from './host';
import { LEASE_EVENTS, USE_EVENT } from './lease-signals';
import { Cut, probeSession, sessionWatch } from './session-watch';
import { opening } from './opening.svelte';
import { backOf, lostNameOf } from './way-back';

const PERSON_EVENTS = [...LEASE_EVENTS, USE_EVENT];
const REOPEN_PATH = '/?again=1';

export const cutOff = $state<{ cut: Cut; open: () => void }>({ cut: Cut.None, open: () => undefined });

type Place = () => { route: string; board: string | null; boardUnsaved: boolean };

export function watchSession(place: Place): () => void {
  const socket = link as Partial<SocketLink>;
  if (!isSid(hostIdOf(location.hostname)) || !socket.end || !socket.waiting || !socket.hurry) {
    return () => undefined;
  }

  const { end, waiting, hurry } = socket as SocketLink;

  let toldApp = false;

  function reopen() {
    const { route, board, boardUnsaved } = place();
    const back = backOf({ route, board, lost: [...waiting().flatMap(lostNameOf), ...(boardUnsaved ? ['changes on the board'] : [])] });
    if (app && !toldApp) {
      toldApp = true;
      app.sessionEnded(back);
      return;
    }

    location.assign(`${REOPEN_PATH}#${back}`);
  }

  const watch = sessionWatch({
    probe: () => probeSession(fetch),
    end,
    hurry,
    reopen,
    mayReopen: () => cloudWork.work !== null,
    opening: () => opening.active && !opening.ready,
    show: (cut) => (cutOff.cut = cut),
    now: Date.now,
    after: (run, ms) => void setTimeout(run, ms)
  });

  const returned = () => document.hidden || watch.returned();
  const leaving = (event: BeforeUnloadEvent) => cutOff.cut === Cut.Waiting && waiting().flatMap(lostNameOf).length > 0 && event.preventDefault();
  cutOff.open = watch.open;
  onLinkState({ open: watch.opened, closed: watch.closed, ended: watch.ended });
  PERSON_EVENTS.forEach((name) => window.addEventListener(name, watch.person, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', returned);
  window.addEventListener('beforeunload', leaving);

  return () => {
    PERSON_EVENTS.forEach((name) => window.removeEventListener(name, watch.person, { capture: true }));
    document.removeEventListener('visibilitychange', returned);
    window.removeEventListener('beforeunload', leaving);
  };
}
