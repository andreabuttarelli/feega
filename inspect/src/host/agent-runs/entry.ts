import { IDLE, switching, type TreeSwitch } from '../tree-switch';

export type Entered = { run: string; agent: string; label: string; following: boolean };
export type Listed = { id: string; working: boolean };

export type EntryDeps = {
  find: (run: string) => { dir: string; agent: string; working: boolean } | null;
  where: () => string;
  useRoot: (dir: string | null) => Promise<unknown>;
  post: (entered: Entered | null) => unknown;
  moving: (state: TreeSwitch) => unknown;
};

const SHORT_ID_CHARS = 4;

export function agentEntry(deps: EntryDeps) {
  let entered: Entered | null = null;
  let origin: string | null = null;

  async function enter(run: string) {
    const found = deps.find(run);
    if (!found) {
      deps.moving(IDLE);

      return;
    }

    const previous = origin;
    origin ??= deps.where();
    if (!(await switching(deps.moving, run, () => deps.useRoot(found.dir)))) {
      origin = previous;

      return;
    }

    entered = { run, agent: found.agent, label: run.slice(0, SHORT_ID_CHARS), following: found.working };
    deps.post(entered);
  }

  async function leave() {
    if (!entered || origin === null) {
      deps.moving(IDLE);

      return;
    }

    const back = origin;
    entered = null;
    origin = null;
    await switching(deps.moving, null, () => deps.useRoot(back));
    deps.post(null);
  }

  async function listed(runs: Listed[]) {
    const here = entered && runs.find((run) => run.id === entered!.run);
    if (entered && (!here || (entered.following && !here.working))) {
      await leave();
    }
  }

  return { enter, leave, listed, show: () => deps.post(entered) };
}

export type AgentEntry = ReturnType<typeof agentEntry>;
