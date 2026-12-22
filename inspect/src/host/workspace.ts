import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { appOf, type RepoFacts } from '@feega/dev-run/run-plan';
import { appOffers, type AppOffer } from './app-offers';
import { Layout, type Workspace } from './workspace-model';

const CONFIG_FILE = join('.feega', 'workspace.json');
const REPO_MARK = '.git';
const MIN_PROJECTS = 2;

const exists = (path: string) => access(path).then(() => true, () => false);

type Entry = { name?: unknown; path?: unknown };

type Config = { projects: Entry[] | null; hosts: Record<string, unknown> };

async function configOf(folder: string): Promise<Config> {
  try {
    const { projects, hosts } = JSON.parse(await readFile(join(folder, CONFIG_FILE), 'utf8')) as { projects?: unknown; hosts?: unknown };

    return { projects: Array.isArray(projects) ? (projects as Entry[]) : null, hosts: hosts && typeof hosts === 'object' ? (hosts as Record<string, unknown>) : {} };
  } catch {
    return { projects: null, hosts: {} };
  }
}

function hostsOf(raw: Record<string, unknown>, projects: AppOffer[]): Record<string, string> {
  const paths = new Set(projects.map((project) => project.path));
  const known = Object.entries(raw).flatMap(([host, path]) => {
    const app = typeof path === 'string' ? appOf(path) : null;

    return app !== null && paths.has(app) ? [[host, app]] : [];
  });

  return Object.fromEntries(known);
}

function listed(entries: Entry[], offers: AppOffer[]): AppOffer[] {
  return entries.flatMap(({ name, path }) => {
    const offer = typeof path === 'string' ? offers.find((each) => each.path === appOf(path)) : undefined;

    return offer ? [{ ...offer, name: typeof name === 'string' && name ? name : offer.name }] : [];
  });
}

async function layoutOf(folder: string, projects: AppOffer[]): Promise<Layout> {
  const own = await Promise.all(projects.map((project) => exists(join(folder, project.path, REPO_MARK))));

  return own.every(Boolean) ? Layout.Siblings : Layout.Monorepo;
}

export async function detectWorkspace(folder: string, facts: RepoFacts): Promise<Workspace | null> {
  const offers = await appOffers(folder, facts);
  const config = await configOf(folder);
  const projects = config.projects ? listed(config.projects, offers) : offers;
  if (projects.length < MIN_PROJECTS) {
    return null;
  }

  return { layout: await layoutOf(folder, projects), hosts: hostsOf(config.hosts, projects), projects: projects.map(({ name, path, framework, icon }) => ({ name, path, framework, icon })) };
}
