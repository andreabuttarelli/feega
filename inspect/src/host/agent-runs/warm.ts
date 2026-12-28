export type Listed = { dir: string; working: boolean };

export type WarmDeps<S> = {
  start: (dir: string) => Promise<S | null>;
  stop: (server: S) => void;
};

export function agentWarm<S>({ start, stop }: WarmDeps<S>) {
  const held = new Map<string, Promise<S | null>>();
  const begun = new Set<string>();

  function begin(dir: string) {
    if (begun.has(dir)) {
      return;
    }

    begun.add(dir);
    void ensure(dir);
  }

  function ensure(dir: string): Promise<S | null> {
    const known = held.get(dir);
    if (known) {
      return known;
    }

    const pending = start(dir).catch(() => null);
    held.set(dir, pending);
    void pending.then((server) => !server && held.get(dir) === pending && held.delete(dir));

    return pending;
  }

  async function release(dir: string) {
    const pending = held.get(dir);
    held.delete(dir);
    const server = await pending;
    if (server) {
      stop(server);
    }
  }

  function listed(runs: Listed[]) {
    runs.filter((run) => run.working).forEach((run) => begin(run.dir));

    const present = new Set(runs.map((run) => run.dir));
    [...begun].filter((dir) => !present.has(dir)).forEach((dir) => {
      begun.delete(dir);
      void release(dir);
    });
  }

  async function take(dir: string): Promise<S | null> {
    const server = (await held.get(dir)) ?? null;
    held.delete(dir);

    return server;
  }

  function keep(dir: string, server: S) {
    held.set(dir, Promise.resolve(server));
  }

  async function stopAll() {
    await Promise.all([...held.keys()].map(release));
    begun.clear();
  }

  const has = (dir: string) => held.has(dir);

  return { listed, take, keep, has, ensure, release, stopAll };
}

export type AgentWarm<S> = ReturnType<typeof agentWarm<S>>;
