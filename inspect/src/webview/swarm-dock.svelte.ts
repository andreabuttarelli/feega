import type { Noted, Summary } from './swarm-engine';
import type { Cursor, RunPhase } from './swarm-run.svelte';
import type { GoalRow, PilotKind } from './swarm-setup';

export type DockSource = {
  routes: string[];
  canReplay: boolean;
  phase: RunPhase;
  summary: Summary | null;
  cursors: Cursor[];
  start: (goals: GoalRow[], start: string, pilot: PilotKind) => void;
  stop: () => void;
  replay: () => void;
  focus: (id: string) => void;
  fix: (finding: Noted) => void;
};

export function swarmDock() {
  let source = $state.raw<DockSource | null>(null);
  let asked = $state(0);

  return {
    get source() {
      return source;
    },
    get asked() {
      return asked;
    },
    attach(next: DockSource) {
      source = next;

      return () => {
        if (source === next) {
          source = null;
        }
      };
    },
    open() {
      asked++;
    }
  };
}

export const dock = swarmDock();
