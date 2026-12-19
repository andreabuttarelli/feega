const FOUND_TRIES = 3;
const FOUND_TIMEOUT_MS = 800;
const RETRY_MS = 300;
const KEPT_BASELINES = 8;
const PAGE_ROOT = /^\((?:html|page|body)\)/;

type Deps = {
  shoot: (source: string, scope: string) => Promise<string | null>;
  found: (source: string, scope: string) => Promise<boolean>;
  wait: (ms: number) => Promise<void>;
  keep: (change: number, before: string | null, after: string | null) => void;
};

type Ticket = { source: string; scope: string; before: string | null };

const shootable = (source: string | null): source is string => source !== null && !PAGE_ROOT.test(source);
const keyOf = (source: string, scope: string) => (scope ? `${scope}|${source}` : source);

export function visualShots({ shoot, found, wait, keep }: Deps) {
  const bases = new Map<string, string>();
  const tickets: Ticket[] = [];
  let line: Promise<void> = Promise.resolve();

  const safeShoot = (source: string, scope: string): Promise<string | null> => shoot(source, scope).catch(() => null);

  const remember = (key: string, png: string) => {
    bases.delete(key);
    bases.set(key, png);
    const oldest = bases.keys().next().value;
    if (bases.size > KEPT_BASELINES && oldest !== undefined) {
      bases.delete(oldest);
    }
  };

  const refound = async (source: string, scope: string): Promise<boolean> => {
    for (let attempt = 0; attempt < FOUND_TRIES; attempt++) {
      const seen = await Promise.race([found(source, scope).catch(() => false), wait(FOUND_TIMEOUT_MS).then(() => false)]);
      if (seen) {
        return true;
      }
      await wait(RETRY_MS);
    }

    return false;
  };

  async function baseline(source: string | null, scope = '') {
    if (!shootable(source)) {
      return;
    }
    const key = keyOf(source, scope);
    if (bases.has(key)) {
      return;
    }
    const png = await safeShoot(source, scope);
    if (png !== null) {
      remember(key, png);
    }
  }

  async function finish(change: number) {
    const ticket = tickets.shift();
    if (!ticket) {
      return;
    }
    const { source, scope, before } = ticket;
    const after = shootable(source) && (await refound(source, scope)) ? await safeShoot(source, scope) : null;
    keep(change, before, after);
    if (after !== null) {
      remember(keyOf(source, scope), after);
    }
  }

  return {
    baseline,
    writing: (source: string, scope = '') => void tickets.push({ source, scope, before: shootable(source) ? (bases.get(keyOf(source, scope)) ?? null) : null }),
    refused: () => void tickets.shift(),
    settled: (change: number): Promise<void> => (line = line.then(() => finish(change)))
  };
}
