import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE = fileURLToPath(new URL('./fixtures/workspace-siblings', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const REPOS = ['landing', 'app'];
const HOSTS = { 'app.example': 'app', 'www.acme.example': 'landing' };
const IDENTITY = ['-c', 'user.name=Feega Test', '-c', 'user.email=test@feega.app'];

export function siblingWorkspace(): string {
  const folder = mkdtempSync(join(tmpdir(), 'feega-siblings-'));
  mkdirSync(join(folder, '.feega'));
  writeFileSync(join(folder, '.feega', 'workspace.json'), JSON.stringify({ hosts: HOSTS }));
  for (const name of REPOS) {
    const repo = join(folder, name);
    cpSync(join(SOURCE, name), repo, { recursive: true });
    symlinkSync(MODULES, join(repo, 'node_modules'));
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
