import { untrack } from 'svelte';
import { noticeFade } from './notice-fade';

type Problem = { text: string; at?: unknown } | null;

export function problemFading({ problem, clear, project }: { problem: () => Problem; clear: () => void; project: () => string }) {
  const fade = noticeFade(clear);

  $effect(() => (problem() ? fade.start() : fade.stop()));

  $effect(() => {
    project();
    untrack(clear);
  });

  const hold = () => fade.hold();
  const release = () => fade.release();

  return {
    onhold: (held: boolean) => (held ? hold() : release()),
    holds: { onpointerenter: hold, onpointerleave: release, onfocusin: hold, onfocusout: release }
  };
}
