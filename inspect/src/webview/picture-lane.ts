type Deps = {
  parallel: number;
  limitMs: number;
  ready: () => Promise<void>;
  rank: (key: string) => number;
  take: (key: string) => Promise<boolean>;
  missed: (key: string) => void;
};

type Turn = { done: Promise<void>; finish: () => void };

function newTurn(): Turn {
  let finish = () => undefined as void;
  const done = new Promise<void>((resolve) => (finish = resolve));

  return { done, finish };
}

export function pictureLane({ parallel, limitMs, ready, rank, take, missed }: Deps) {
  const waiting = new Map<string, Turn>();
  const busy = new Set<string>();
  let starting = 0;

  const nearest = (): string | undefined => [...waiting.keys()].filter((key) => !busy.has(key)).sort((a, b) => rank(a) - rank(b))[0];

  function withinLimit(key: string): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout>;
    const late = new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(false), limitMs)));

    return Promise.race([take(key).catch(() => false), late]).finally(() => clearTimeout(timer));
  }

  async function turn() {
    starting += 1;
    await ready();
    starting -= 1;
    const key = nearest();
    if (key === undefined) {
      return;
    }
    const { finish } = waiting.get(key)!;
    waiting.delete(key);
    busy.add(key);
    (await withinLimit(key)) || missed(key);
    busy.delete(key);
    finish();
    pump();
  }

  function pump() {
    const free = parallel - busy.size - starting;
    const wanted = [...waiting.keys()].filter((key) => !busy.has(key)).length - starting;
    for (let i = 0; i < Math.min(free, wanted); i++) {
      void turn();
    }
  }

  return {
    ask(key: string): Promise<void> {
      const turn = waiting.get(key) ?? newTurn();
      waiting.set(key, turn);
      pump();

      return turn.done;
    }
  };
}
