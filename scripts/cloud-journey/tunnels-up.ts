import { Port } from './paths';
import { openTunnel } from './tunnels';

const WAIT_BETWEEN_TRIES_MS = 15 * 60_000;
const MAX_TRIES = 8;
const GAP_BETWEEN_TUNNELS_MS = 20_000;

const NAMED_TUNNELS: Array<[string, Port]> = [
  ['tunnel-relay', Port.Relay],
  ['tunnel-app', Port.App],
  ['tunnel-storage', Port.Storage],
];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function openAll(): Promise<void> {
  for (const [name, port] of NAMED_TUNNELS) {
    console.log(name, await openTunnel(name, port));
    await sleep(GAP_BETWEEN_TUNNELS_MS);
  }
}

for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
  try {
    await openAll();
    console.log('tunnels up');
    process.exit(0);
  } catch (error) {
    console.log(`try ${attempt} failed: ${String(error).split('\n').slice(-2).join(' ')}`);
    await sleep(WAIT_BETWEEN_TRIES_MS);
  }
}

console.log('still blocked after 2 hours');
process.exit(1);
