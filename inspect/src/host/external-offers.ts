import { connect } from 'node:net';
import { appChoicesIn, Framework, type RepoFacts } from '@feega/dev-run/run-plan';
import { appOffers } from './app-offers';

export type ExternalOffer = { name: string; url: string };

export type Probe = (port: number) => Promise<boolean>;

const LOCALHOST = '127.0.0.1';
const PROBE_TIMEOUT_MS = 300;

const FRAMEWORK_PORTS: Record<Framework, number> = {
  [Framework.SvelteKit]: 5173,
  [Framework.Nuxt]: 3000,
  [Framework.Astro]: 4321,
  [Framework.ReactRouter]: 5173,
  [Framework.Next]: 3000,
  [Framework.Gatsby]: 8000,
  [Framework.Angular]: 4200,
  [Framework.Cra]: 3000,
  [Framework.Expo]: 8081,
  [Framework.Vite]: 5173,
  [Framework.Generic]: 3000
};

const COMMON_PORTS = [3000, 3001, 4000, 4173, 4200, 4321, 5000, 5173, 5174, 8000, 8080];

export const portIsOpen: Probe = (port) =>
  new Promise((resolve) => {
    const socket = connect(port, LOCALHOST);
    const done = (open: boolean) => (socket.destroy(), resolve(open));

    socket.setTimeout(PROBE_TIMEOUT_MS, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });

type Candidate = { name: string; port: number };

export async function externalOffers(workspace: string, facts: RepoFacts, taken: number[], probe: Probe = portIsOpen): Promise<ExternalOffer[]> {
  const named = await appOffers(workspace, facts);
  const apps: Candidate[] = appChoicesIn(facts).map(({ dir, framework }) => ({ name: named.find((one) => one.path === dir)?.name ?? dir, port: FRAMEWORK_PORTS[framework] }));
  const known = new Set(apps.map((one) => one.port));
  const common: Candidate[] = COMMON_PORTS.filter((port) => !known.has(port)).map((port) => ({ name: `localhost:${port}`, port }));
  const candidates = [...apps, ...common].filter((one) => !taken.includes(one.port));
  const open = await Promise.all(candidates.map((one) => probe(one.port)));

  return candidates.filter((_, i) => open[i]).map(({ name, port }) => ({ name, url: `http://localhost:${port}/` }));
}
