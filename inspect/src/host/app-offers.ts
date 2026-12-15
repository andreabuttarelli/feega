import { readFile } from 'node:fs/promises';
import { basename, extname, join, posix } from 'node:path';
import { appChoicesIn, FRAMEWORK_LABELS, type RepoFacts } from '@feega/dev-run/run-plan';

export type AppOffer = { name: string; path: string; framework: string; icon: string | null };

const ICON_FILES = ['public/favicon.svg', 'public/icon.svg', 'static/favicon.svg', 'app/icon.svg', 'src/app/icon.svg', 'favicon.svg', 'public/favicon.png', 'static/favicon.png', 'public/favicon.ico', 'static/favicon.ico', 'favicon.ico'];

const ICON_TYPES: Record<string, string> = { '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

const MAX_ICON_BYTES = 20_000;

async function iconOf(appRoot: string): Promise<string | null> {
  for (const file of ICON_FILES) {
    const bytes = await readFile(join(appRoot, file)).catch(() => null);
    if (bytes && bytes.length <= MAX_ICON_BYTES) {
      return `data:${ICON_TYPES[extname(file)]};base64,${bytes.toString('base64')}`;
    }
  }

  return null;
}

function nameOf(facts: RepoFacts, workspace: string, dir: string): string {
  const folder = posix.basename(dir) || basename(workspace);
  try {
    const { name } = JSON.parse(facts.texts[posix.join(dir, 'package.json')] ?? '{}') as { name?: string };

    return name || folder;
  } catch {
    return folder;
  }
}

export async function appOffers(workspace: string, facts: RepoFacts): Promise<AppOffer[]> {
  return Promise.all(appChoicesIn(facts).map(async ({ dir, framework }) => ({ name: nameOf(facts, workspace, dir), path: dir, framework: FRAMEWORK_LABELS[framework], icon: await iconOf(join(workspace, dir)) })));
}
