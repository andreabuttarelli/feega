const LOOK_MS = 1_000;

export type Engine = { close: () => Promise<void> };

export type HomeEnginePorts = {
  mayServe: () => Promise<boolean>;
  start: () => Promise<Engine>;
  busy: () => boolean;
  wanted: () => boolean;
  keep: () => void;
  release: () => void;
  sleep: (ms: number) => Promise<void>;
};

export const shownAfter = <Port extends { show: () => Promise<unknown> }>(port: Port, left: Promise<unknown>): Port => ({ ...port, show: async () => (await left, port.show()) });

export function homeEngine({ mayServe, start, busy, wanted, keep, release, sleep }: HomeEnginePorts): { retire: () => Promise<void> } {
  let leaving = false;

  const look = async () => {
    keep();
    await sleep(LOOK_MS);
  };

  const drain = async () => {
    let answered = false;
    while (busy()) {
      answered = true;
      await look();
    }
    if (answered) {
      await look();
    }
  };

  const serve = async () => {
    while (!leaving) {
      if (!(await mayServe())) {
        await sleep(LOOK_MS);
        continue;
      }

      const engine = await start();
      while (!leaving && !wanted()) {
        await look();
      }
      await drain();
      await engine.close();
      release();
      if (!leaving) {
        await sleep(LOOK_MS);
      }
    }
  };
  const served = serve().catch(() => undefined);

  const retire = async () => {
    leaving = true;
    await served;
  };

  return { retire };
}
