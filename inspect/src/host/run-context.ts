import { existsSync, readFileSync } from 'node:fs';

export enum LaunchedBy {
  ClaudeCode = 'claude_code',
  Cursor = 'cursor',
  Codex = 'codex',
  Gemini = 'gemini',
  VsCode = 'vscode',
  Terminal = 'terminal'
}

export type RunContext = { ci: boolean; tty: boolean; container: boolean; launched_by: LaunchedBy };

export type Probes = { tty: boolean; exists: (path: string) => boolean; read: (path: string) => string };

const CONTAINER_FILE = '/.dockerenv';
const CGROUP_FILE = '/proc/1/cgroup';
const CONTAINER_CGROUP = /docker|kubepods|containerd|lxc|podman/i;
const OFF_VALUES = ['', '0', 'false'];

const CI_MARKERS = ['CI', 'GITHUB_ACTIONS', 'GITLAB_CI', 'BUILDKITE', 'CIRCLECI', 'JENKINS_URL', 'TF_BUILD', 'TRAVIS', 'APPVEYOR', 'DRONE', 'TEAMCITY_VERSION', 'CODEBUILD_BUILD_ID', 'BITBUCKET_BUILD_NUMBER'];

const LAUNCHERS: [(env: NodeJS.ProcessEnv) => boolean, LaunchedBy][] = [
  [(env) => Boolean(env.CLAUDECODE), LaunchedBy.ClaudeCode],
  [(env) => Boolean(env.CURSOR_TRACE_ID || env.CURSOR_AGENT), LaunchedBy.Cursor],
  [(env) => Object.keys(env).some((name) => name.startsWith('CODEX_')), LaunchedBy.Codex],
  [(env) => Boolean(env.GEMINI_CLI), LaunchedBy.Gemini],
  [(env) => env.TERM_PROGRAM === 'vscode', LaunchedBy.VsCode]
];

export const nodeProbes = (): Probes => ({ tty: process.stdout.isTTY === true, exists: existsSync, read: (path) => readFileSync(path, 'utf8') });

const inContainer = ({ exists, read }: Probes): boolean => {
  if (exists(CONTAINER_FILE)) {
    return true;
  }
  try {
    return CONTAINER_CGROUP.test(read(CGROUP_FILE));
  } catch {
    return false;
  }
};

export const runContextOf = (env: NodeJS.ProcessEnv, probes: Probes = nodeProbes()): RunContext => ({
  ci: CI_MARKERS.some((name) => !OFF_VALUES.includes((env[name] ?? '').toLowerCase())),
  tty: probes.tty,
  container: inContainer(probes),
  launched_by: LAUNCHERS.find(([matches]) => matches(env))?.[1] ?? LaunchedBy.Terminal
});
