export type Entered = { run: string; agent: string; label: string };

export type EntryDeps = {
  find: (run: string) => { dir: string; agent: string } | null;
  where: () => string;
  useRoot: (dir: string | null) => Promise<unknown>;
  post: (entered: Entered | null) => unknown;
};

const SHORT_ID_CHARS = 4;

export function agentEntry(deps: EntryDeps) {
  let entered: Entered | null = null;
  let origin: string | null = null;

  async function enter(run: string) {
    const found = deps.find(run);
    if (!found) {
      return;
    }

    origin ??= deps.where();
    await deps.useRoot(found.dir);
    entered = { run, agent: found.agent, label: run.slice(0, SHORT_ID_CHARS) };
    deps.post(entered);
  }

  async function leave() {
    if (!entered || origin === null) {
      return;
    }

    const back = origin;
    entered = null;
    origin = null;
    await deps.useRoot(back);
    deps.post(null);
  }

  async function listed(runs: string[]) {
    if (entered && !runs.includes(entered.run)) {
      await leave();
    }
  }

  return { enter, leave, listed, show: () => deps.post(entered) };
}

export type AgentEntry = ReturnType<typeof agentEntry>;
