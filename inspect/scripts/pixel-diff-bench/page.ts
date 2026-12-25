import { GOLDEN, pairs, type Pair } from '../../src/webview/pixel-diff.fixtures';
import type { Raster } from '../../src/webview/pixel-diff';
import { IMPLEMENTATIONS, type Instance } from './implementations';

const HEARTBEAT_QUIET_MS = 4;

const copy = (picture: Raster): Raster => ({ ...picture, data: new Uint8ClampedArray(picture.data) });

async function digestOf(data: Uint8ClampedArray): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));

  return [...hash.slice(0, 8)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function heartbeat() {
  let last = performance.now();
  let longest = 0;
  let running = true;
  const channel = new MessageChannel();
  channel.port1.onmessage = () => {
    const now = performance.now();
    longest = Math.max(longest, now - last);
    last = now;
    if (running) {
      setTimeout(() => channel.port2.postMessage(0), HEARTBEAT_QUIET_MS);
    }
  };
  channel.port2.postMessage(0);

  return {
    stop: () => {
      running = false;
      longest = Math.max(longest, performance.now() - last);

      return longest;
    }
  };
}

const all = pairs();
const warm: Instance[] = [];
let fresh: Instance;

const measure = async (instance: Instance, pair: number) => {
  const { before, after } = all[pair];
  const [a, b] = [copy(before), copy(after)];
  const beat = heartbeat();
  const started = performance.now();
  const found = await instance.run(a, b);
  const ms = performance.now() - started;
  const blocked = beat.stop();
  const golden = GOLDEN[all[pair].name];
  const exact = !!found && found.changed === golden.changed && (await digestOf(found.overlay.data)) === golden.digest;

  return { ms, blocked, exact, timing: instance.timing?.() ?? null };
};

const api = {
  implementations: IMPLEMENTATIONS.map((each) => each.name),
  pairs: all.map((each: Pair) => ({ name: each.name, pixels: Math.max(each.before.width, each.after.width) * Math.max(each.before.height, each.after.height) })),
  setup: async () => {
    for (const each of IMPLEMENTATIONS) {
      const instance = each.make();
      await instance.warm?.();
      warm.push(instance);
    }
  },
  fresh: (implementation: number) => {
    fresh = IMPLEMENTATIONS[implementation].make();
  },
  once: (implementation: number, pair: number) => measure(warm[implementation], pair),
  first: (pair: number) => measure(fresh, pair)
};

(window as unknown as { bench: typeof api }).bench = api;
