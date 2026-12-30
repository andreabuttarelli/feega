import { describe, expect, it } from 'vitest';
import { skippedReport } from './install-report';
import { problemIn, problemOf } from './start-problem';

const SVELTE_CONFIG_LOG = `The dev server exited (1). Fix the error in the logs, then start it again.
at file:///tmp/fsp/hm/f-svelte/svelte.config.js?ts=1798130325773:1:7
at ModuleJob.run (node:internal/modules/esm/module_job:437:25)
at async load_svelte_config (file:///repo/node_modules/@sveltejs/kit/src/core/config/index.js:171:17)`;

const MISSING_PACKAGE_LOG = `npm error code E404
npm error 404 Not Found - GET https://registry.npmjs.org/no-such-package-feega-fixture - Not found
npm error 404  The requested resource 'no-such-package-feega-fixture@9.9.9' could not be found or you do not have permission to access it.`;

const OFFLINE_LOG = `npm error code ENOTCACHED
npm error request to https://registry.npmjs.org/feega-fixture-never-cached failed: cache mode is 'only-if-cached' but no cached response is available.`;

const PORT_LOG = `Port 5173 is already in use. Stop the process using it, or pick another port in your dev script, then run Feega again: > dev
Error: listen EADDRINUSE: address already in use 127.0.0.1:5173`;

describe('problemOf', () => {
  it('knows the packages are missing when installing is turned off', () => {
    expect(problemOf(skippedReport(['npm', 'install'], '/app')).sentence).toBe('the packages are not installed yet.');
  });

  it('names a package that does not exist and opens package.json', () => {
    const problem = problemOf(MISSING_PACKAGE_LOG);

    expect(problem.sentence).toBe('the package no-such-package-feega-fixture does not exist. remove it or change its name.');
  });

  it('says there is no network when npm cannot reach the registry', () => {
    expect(problemOf(OFFLINE_LOG)).toEqual({ sentence: 'there is no network, so the packages cannot be downloaded.' });
  });

  it('says which port is busy and offers another one', () => {
    const problem = problemOf(PORT_LOG);

    expect(problem.sentence).toBe('another project uses port 5173.');
  });

  it('points at the config file and line that throws', () => {
    const problem = problemOf(SVELTE_CONFIG_LOG);

    expect(problem.sentence).toBe('svelte.config.js, line 1, has an error.');
  });

  it('names the Node version a project asks for', () => {
    const problem = problemOf('You are using Node.js 18.19.0. Vite requires Node.js version 20.19+ or higher.');

    expect(problem.sentence).toBe('this project needs Node 20.19+.');
  });

  it('reads the engines complaint of npm', () => {
    expect(problemOf("npm warn EBADENGINE Unsupported engine {\nnpm warn EBADENGINE   package: 'x@1',\nnpm warn EBADENGINE   required: { node: '>=22' },").sentence).toBe('this project needs Node >=22.');
  });

  it('says the project has no dev script', () => {
    const problem = problemOf('npm error Missing script: "dev"');

    expect(problem.sentence).toBe('package.json has no dev script.');
  });

  it('offers to install when the packages are missing', () => {
    expect(problemOf('sh: vite: command not found').sentence).toBe('the packages are not installed yet.');
    expect(problemOf("Dependencies aren't installed.").sentence).toBe('the packages are not installed yet.');
  });

  it('falls back to the logs when nothing matches', () => {
    expect(problemOf('something odd happened')).toEqual({ sentence: 'the project does not start.' });
  });

  it('ignores terminal colours in the log', () => {
    expect(problemOf('\u001b[31mError: listen EADDRINUSE: address already in use :::3000\u001b[0m').sentence).toBe('another project uses port 3000.');
  });

  it('does not take an error code for a missing variable', () => {
    expect(problemOf('Error [ERR_REQUIRE_ESM]: a dynamic import is required')).toEqual({ sentence: 'the project does not start.' });
    expect(problemOf("missing file, code: 'MODULE_NOT_FOUND'").env).toBeUndefined();
  });

  it('names the missing variable when a config file is the one that asks for it', () => {
    expect(problemOf('Error: missing STRIPE_KEY\n    at file:///shop/vite.config.js:1:7').env).toEqual(['STRIPE_KEY']);
  });

  it('names missing environment variables', () => {
    expect(problemOf('Error: supabaseUrl is required. Set PUBLIC_SUPABASE_URL')).toEqual({
      sentence: 'missing environment variable: PUBLIC_SUPABASE_URL.',
      env: ['PUBLIC_SUPABASE_URL']
    });
    expect(problemOf('Error: missing STRIPE_KEY\nAUTH_SECRET is not set')).toEqual({
      sentence: 'missing environment variables: STRIPE_KEY, AUTH_SECRET.',
      env: ['STRIPE_KEY', 'AUTH_SECRET']
    });
  });

  it('finds the missing variable above a stack trace longer than the reason', () => {
    const trace = Array.from({ length: 12 }, (_, at) => `    at step${at} (file:///shop/node_modules/vite/dist/node/cli.js:${at}:1)`);
    const output = ['Error: missing STRIPE_KEY', ...trace].join('\n');

    expect(problemIn(trace.slice(-5).join('\n'), output).env).toEqual(['STRIPE_KEY']);
    expect(problemIn('listen EADDRINUSE: address already in use :::3000', output)).toEqual({ sentence: 'another project uses port 3000.' });
  });
});
