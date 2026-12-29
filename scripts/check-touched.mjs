import { spawn, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'origin/dev';
const BASELINE_FILE = 'scripts/type-baseline.json';
const ERROR_LINE = /^\d+ ERROR "([^"]+)"/;
const ENV_FILE = '.env';
const ENV_EXAMPLE = '.env.example';
const BUDGET_MS = 300_000;
const EXIT_FAILED = 1;
const EXIT_TIMED_OUT = 2;
const SOURCE_ROOTS = ['inspect/src', 'src', 'packages', 'npx/src', 'desktop/src', 'scripts', 'mobile/src'];
const WORKFLOW_FILE = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const SOURCE_FILE = /\.(ts|mjs|js|svelte)$/;
const TEST_FILE = /\.test\.(ts|js)$/;
const DOM_TEST_FILE = /\.dom\.test\.ts$/;
const IMPORT = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;
const SKIPPED_DIRS = new Set(['node_modules', '.svelte-kit', 'dist', 'impact-fixtures']);
const PROJECT_PREFIXES = { inspect: ['inspect/'], mobile: ['mobile/'], root: ['src/', 'packages/'] };
const ROOT_PROJECT = 'root';
const MOBILE_TEST = /^mobile\//;
const LANDING_TEST = /^landing\//;
const SUFFIXES = ['', '.ts', '.svelte', '.mjs', '.js', '/index.ts', '/index.js'];

const projectOf = (file) => Object.keys(PROJECT_PREFIXES).find((name) => PROJECT_PREFIXES[name].some((prefix) => file.startsWith(prefix)));

export function countsOf(lines) {
  const counts = {};
  for (const line of lines) {
    const file = ERROR_LINE.exec(line)?.[1];
    if (file) {
      counts[file] = (counts[file] ?? 0) + 1;
    }
  }

  return counts;
}

export const regressionsOf = (counts, baseline, changed) =>
  changed.filter((file) => (counts[file] ?? 0) > (baseline[file] ?? 0)).map((file) => `${file}: ${counts[file]} errors, baseline ${baseline[file] ?? 0}`);

export const verdictOf = (result) => (result.timedOut ? 'TIMED OUT, not checked' : result.code === 0 ? 'ok' : 'FAILED');

export function exitCodeOf(results) {
  if (results.some((result) => !result.timedOut && result.code !== 0)) {
    return EXIT_FAILED;
  }

  return results.some((result) => result.timedOut) ? EXIT_TIMED_OUT : 0;
}

export function checkPlan(changed, graph) {
  const importers = {};
  for (const [file, imports] of Object.entries(graph)) {
    for (const target of imports) {
      (importers[target] ??= []).push(file);
    }
  }
  const tests = new Set();
  for (const file of changed) {
    if (TEST_FILE.test(file)) {
      tests.add(file);
      continue;
    }
    for (const importer of importers[file] ?? []) {
      if (TEST_FILE.test(importer)) {
        tests.add(importer);
      }
    }
    for (const importer of importers[file] ?? []) {
      for (const sibling of importers[importer] ?? []) {
        if (TEST_FILE.test(sibling) && importer.replace(/\.[^.]+$/, '') === sibling.replace(/\.(dom\.)?test\.[^.]+$/, '')) {
          tests.add(sibling);
        }
      }
    }
  }
  const projects = new Set(changed.map(projectOf).filter(Boolean));
  const ordered = [...tests];

  return { tests: ordered.filter((file) => !DOM_TEST_FILE.test(file) && !MOBILE_TEST.test(file) && !LANDING_TEST.test(file)), mobile: ordered.filter((file) => MOBILE_TEST.test(file)), landing: ordered.filter((file) => LANDING_TEST.test(file)), dom: ordered.filter((file) => DOM_TEST_FILE.test(file)), projects: [...projects], workflows: changed.filter((file) => WORKFLOW_FILE.test(file)) };
}

function walk(dir, out) {
  if (!existsSync(dir)) {
    return;
  }
  for (const name of readdirSync(dir)) {
    if (SKIPPED_DIRS.has(name)) {
      continue;
    }
    const path = join(dir, name);
    const entry = lstatSync(path);
    if (entry.isSymbolicLink()) {
      continue;
    }
    if (entry.isDirectory()) {
      walk(path, out);
      continue;
    }
    if (SOURCE_FILE.test(name)) {
      out.push(path);
    }
  }
}

function resolveImport(from, spec, known) {
  const base = spec.startsWith('$lib/') ? join('src/lib', spec.slice('$lib/'.length)) : spec.startsWith('.') ? join(dirname(from), spec) : null;
  if (!base) {
    return null;
  }
  const bare = normalize(base);
  const swapped = bare.replace(/\.js$/, '.ts');

  return [bare, swapped].flatMap((path) => SUFFIXES.map((suffix) => path + suffix)).find((path) => known.has(path)) ?? null;
}

export function importGraph() {
  const files = [];
  SOURCE_ROOTS.forEach((root) => walk(root, files));
  const known = new Set(files);
  const graph = {};
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    graph[file] = [...text.matchAll(IMPORT)].map((match) => resolveImport(file, match[1], known)).filter(Boolean);
  }

  return graph;
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean);

const changedFiles = () => [...new Set([...git('diff', '--name-only', `${BASE}...HEAD`), ...git('diff', '--name-only', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')])].filter((file) => existsSync(file));

function run(label, command, args, env = process.env, cwd = process.cwd()) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(command, args, { env, cwd, detached: true });
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (out += chunk));
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      process.kill(-child.pid, 'SIGKILL');
    }, BUDGET_MS);
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({ label, code: timedOut ? 1 : code, out, seconds: Math.round((Date.now() - started) / 1000), timedOut });
    });
  });
}

const mobileCheck = () => run('types mobile', 'npx', ['tsc', '--noEmit'], process.env, 'mobile');

const checkOf = (project, env, changed) => {
  if (project === 'mobile') {
    return mobileCheck();
  }

  const config = project === ROOT_PROJECT ? './tsconfig.json' : `${project}/tsconfig.json`;

  return run(`types ${project}`, 'npx', ['svelte-check', '--tsconfig', config, '--output', 'machine'], env).then((result) => {
    const baseline = existsSync(BASELINE_FILE) ? JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) : {};
    const lines = result.out.split('\n').map((line) => line.replace(/^\d+ /, '1 '));
    const regressions = regressionsOf(countsOf(lines), baseline, changed);

    return { ...result, code: regressions.length ? 1 : 0, out: regressions.join('\n') };
  });
};

async function main() {
  const changed = changedFiles();
  const plan = checkPlan(changed, importGraph());
  console.log(`changed ${changed.length} files: ${plan.tests.length + plan.dom.length + plan.mobile.length + plan.landing.length} test files, ${plan.projects.length} projects to type check`);
  const svelteProjects = plan.projects.filter((project) => project !== 'mobile');
  const lent = svelteProjects.length > 0 && !existsSync(ENV_FILE);
  if (lent) {
    copyFileSync(ENV_EXAMPLE, ENV_FILE);
  }
  if (svelteProjects.length) {
    execFileSync('npx', ['svelte-kit', 'sync'], { stdio: 'ignore' });
  }
  const jobs = [];
  if (plan.tests.length) {
    jobs.push(run('tests', 'npx', ['vitest', 'run', '--poolOptions.forks.maxForks=2', '--poolOptions.forks.minForks=1', ...plan.tests]));
  }
  if (plan.dom.length) {
    jobs.push(run('dom tests', 'npx', ['vitest', 'run', '--config', 'vitest.dom.config.ts', '--poolOptions.forks.maxForks=1', '--poolOptions.forks.minForks=1', ...plan.dom]));
  }
  if (plan.mobile.length) {
    jobs.push(run('mobile tests', 'npx', ['vitest', 'run', ...plan.mobile.map((file) => file.replace(/^mobile\//, ''))], process.env, 'mobile'));
  }
  if (plan.landing.length) {
    jobs.push(run('landing tests', 'npx', ['vitest', 'run', ...plan.landing.map((file) => file.replace(LANDING_TEST, ''))], process.env, 'landing'));
  }
  if (plan.workflows.length) {
    jobs.push(run('actionlint', 'actionlint', ['-shellcheck=', ...plan.workflows]));
  }
  plan.projects.forEach((project) => jobs.push(checkOf(project, process.env, changed)));
  const results = await Promise.all(jobs);
  if (lent) {
    rmSync(ENV_FILE);
  }
  for (const result of results) {
    console.log(`${verdictOf(result)} ${result.label} (${result.seconds}s)`);
    if (!result.timedOut && result.code !== 0) {
      console.log(result.out.split('\n').filter((line) => /FAIL|×|Error|ERROR|✗/.test(line)).slice(0, 40).join('\n'));
    }
  }
  process.exit(exitCodeOf(results));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
