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

async function entriesOf(folder: string): Promise<Entry[] | null> {
  try {
    const { projects } = JSON.parse(await readFile(join(folder, CONFIG_FILE), 'utf8')) as { projects?: unknown };

    return Array.isArray(projects) ? (projects as Entry[]) : null;
  } catch {
    return null;
  }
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
  const entries = await entriesOf(folder);
  const projects = entries ? listed(entries, offers) : offers;
  if (projects.length < MIN_PROJECTS) {
    return null;
  }

  return { layout: await layoutOf(folder, projects), projects: projects.map(({ name, path, framework, icon }) => ({ name, path, framework, icon })) };
}
