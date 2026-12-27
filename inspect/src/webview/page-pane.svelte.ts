import { plain } from './plain';
import { voice } from './host';
import { Says, type PaneSeen, type PaneState, type PaneWord } from './page-pane';

export const paneNow = $state<{ state: PaneState | null }>({ state: null });

export const paneSays = (word: PaneWord) => window.parent.postMessage(plain(word), location.origin);

export function hearMain() {
  const heard = (event: MessageEvent) => {
    if (event.source !== window.parent || event.origin !== location.origin || event.data?.says !== Says.State) {
      return;
    }
    paneNow.state = event.data.state;
    voice.quiet(!event.data.state.used);
  };
  window.addEventListener('message', heard);

  return () => window.removeEventListener('message', heard);
}

const NOTHING: PaneSeen = { context: null, panel: false };

export const paneSeen = $state<{ of: Record<string, PaneSeen> }>({ of: {} });

export const seenIn = (tab: string | null): PaneSeen => (tab === null ? NOTHING : (paneSeen.of[tab] ?? NOTHING));
