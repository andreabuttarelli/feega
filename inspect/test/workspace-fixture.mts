import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE = fileURLToPath(new URL('./fixtures/workspace-siblings', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const OWN_CACHES = new Set(['.vite', '.feega-inspect']);
const REPOS = ['landing', 'app'];
const HOSTS = { 'app.example': 'app', 'www.acme.example': 'landing' };
const IDENTITY = ['-c', 'user.name=Feega Test', '-c', 'user.email=test@feega.app'];

function absoluteLinks(folder: string, original: string) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isSymbolicLink() && !isAbsolute(readlinkSync(join(folder, entry.name)))) {
      rmSync(join(folder, entry.name));
      symlinkSync(resolve(original, readlinkSync(join(original, entry.name))), join(folder, entry.name));
    }
  }
}

export function ownModules(repo: string) {
  const own = join(repo, 'node_modules');
  execFileSync('cp', ['-cR', MODULES, own]);
  absoluteLinks(own, MODULES);
  absoluteLinks(join(own, '@feega'), join(MODULES, '@feega'));
  for (const cache of OWN_CACHES) {
    rmSync(join(repo, 'node_modules', cache), { recursive: true, force: true });
  }
}

export function siblingWorkspace(): string {
  const folder = mkdtempSync(join(tmpdir(), 'feega-siblings-'));
  mkdirSync(join(folder, '.feega'));
  writeFileSync(join(folder, '.feega', 'workspace.json'), JSON.stringify({ hosts: HOSTS }));
  for (const name of REPOS) {
    const repo = join(folder, name);
    cpSync(join(SOURCE, name), repo, { recursive: true });
    ownModules(repo);
    writeFileSync(join(repo, '.gitignore'), 'node_modules\n.svelte-kit\n');
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
    execFileSync('git', [...IDENTITY, 'add', '-A'], { cwd: repo });
    execFileSync('git', [...IDENTITY, 'commit', '-q', '-m', 'Start'], { cwd: repo });
  }

  return folder;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(siblingWorkspace());
}
