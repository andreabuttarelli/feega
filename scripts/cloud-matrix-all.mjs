import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { MATRIX_REPOS, publicRepos } from './cloud-matrix-repos.mjs';
import { summaryOf } from './cloud-matrix-summary.mjs';

const OUT = process.env.OUT ?? 'cloud-matrix-out';
const PROFILE = process.env.PROFILE ?? 'chromium';
const ONLY = (process.env.ONLY ?? '').split(',').filter(Boolean);
const WITH_PRIVATE = process.env.WITH_PRIVATE === '1';
const PER_REPO_MS = Number(process.env.PER_REPO_MS ?? 900000);

const wanted = (WITH_PRIVATE ? MATRIX_REPOS : publicRepos()).filter(({ repo }) => !ONLY.length || ONLY.includes(repo));

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const resultsOf = (repo) => {
  try {
    const lines = readFileSync(`${OUT}/results.jsonl`, 'utf-8').trim().split('\n').map((line) => JSON.parse(line));

    return lines.findLast((line) => line.repo === repo)?.results ?? {};
  } catch {
    return {};
  }
};

const rows = [];
for (const { repo, classes } of wanted) {
  console.log(`== ${repo}`);
  spawnSync('node', ['scripts/cloud-matrix.mjs', repo, PROFILE], { stdio: 'inherit', env: { ...process.env, OUT }, timeout: PER_REPO_MS });
  rows.push({ repo, classes, results: resultsOf(repo) });
  writeFileSync(`${OUT}/summary.md`, `${summaryOf(rows)}\n`);
}

console.log(readFileSync(`${OUT}/summary.md`, 'utf-8'));
