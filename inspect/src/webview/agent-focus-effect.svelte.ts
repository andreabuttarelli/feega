import { track } from './agent-focus.svelte';
import type { ChatRow } from '../messages';

export function trackInEffect(chats: ChatRow[]): { runs: () => number; stop: () => void } {
  let runs = 0;

  const stop = $effect.root(() => {
    $effect(() => {
      runs += 1;
      track(chats);
    });
  });

  return { runs: () => runs, stop };
}
