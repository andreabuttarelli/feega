export type PortRange = { first: number; count: number; free: (port: number) => Promise<boolean> };

export function portAllocator({ first, count, free }: PortRange) {
  const held = new Map<string, number>();
  let queue: Promise<unknown> = Promise.resolve();

  async function claim(key: string): Promise<number> {
    const had = held.get(key);
    if (had !== undefined) {
      return had;
    }

    const used = new Set(held.values());
    for (let port = first; port < first + count; port++) {
      if (!used.has(port) && (await free(port))) {
        held.set(key, port);

        return port;
      }
    }

    throw new Error('No free port left for another preview.');
  }

  function take(key: string): Promise<number> {
    const next = queue.then(() => claim(key));
    queue = next.catch(() => undefined);

    return next;
  }

  const release = (key: string) => void held.delete(key);

  const of = (key: string): number | null => held.get(key) ?? null;

  return { take, release, of };
}

export type PortAllocator = ReturnType<typeof portAllocator>;
