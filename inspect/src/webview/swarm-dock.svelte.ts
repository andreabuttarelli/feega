import type { Noted, Summary } from './swarm-engine';
import type { Cursor, RunPhase } from './swarm-run.svelte';
import { pushRun, type PastRun } from './swarm-runs';
import { personasOf, type GoalRow, type PilotKind } from './swarm-setup';
import { reportMarkdown } from './swarm-report';
import type { CmdReply } from '../swarm/command';

const NO_CANVAS = 'Open Flows in Feega first: the test runs on its canvas.';
const NO_GOAL = 'Every person needs a goal.';
const NO_REPORT = 'There is no finished test to report yet.';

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
  let runs = $state.raw<PastRun[]>([]);
  let recorded = $state(0);
  let panel = $state(false);

  return {
    get source() {
      return source;
    },
    get runs() {
      return runs;
    },
    record(run: PastRun) {
      runs = pushRun(runs, run);
      recorded++;
    },
    restore(saved: PastRun[]) {
      runs = saved;
    },
    get panel() {
      return panel;
    },
    togglePanel() {
      panel = !panel;
    },
    hidePanel() {
      panel = false;
    },
    get recorded() {
      return recorded;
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
      panel = true;
      asked++;
    },
    start(rows: GoalRow[], from: string, pilot: PilotKind): CmdReply {
      if (!source) {
        return { ok: false, error: NO_CANVAS };
      }
      if (personasOf(rows, from).length === 0) {
        return { ok: false, error: NO_GOAL };
      }
      source.start(rows, from, pilot);
      panel = true;
      asked++;

      return { ok: true };
    },
    stop(): CmdReply {
      source?.stop();

      return { ok: true };
    },
    report(): CmdReply {
      return source?.summary ? { ok: true, report: reportMarkdown(source.summary) } : { ok: false, error: NO_REPORT };
    }
  };
}

export const dock = swarmDock();
