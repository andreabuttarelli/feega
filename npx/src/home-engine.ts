const LOOK_MS = 1_000;

export type Engine = { close: () => Promise<void> };

export type HomeEnginePorts = {
  mayServe: () => Promise<boolean>;
  start: () => Promise<Engine>;
  busy: () => boolean;
  sleep: (ms: number) => Promise<void>;
};

export function homeEngine({ mayServe, start, busy, sleep }: HomeEnginePorts): { retire: () => Promise<void> } {
  let leaving = false;

  const begin = async (): Promise<Engine | null> => {
    while (!leaving) {
      if (await mayServe()) {
        return start();
      }

      await sleep(LOOK_MS);
    }

    return null;
  };
  const begun = begin().catch(() => null);

  const retire = async () => {
    leaving = true;
    const engine = await begun;
    if (!engine) {
      return;
    }

    let answered = false;
    while (busy()) {
      answered = true;
      await sleep(LOOK_MS);
    }
    if (answered) {
      await sleep(LOOK_MS);
    }
    await engine.close();
  };

  return { retire };
}
