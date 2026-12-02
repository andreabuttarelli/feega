import { describe, expect, it } from 'vitest';
import { LaunchedBy, runContextOf, type Probes } from './run-context';

const probes = (over: Partial<Probes> = {}): Probes => ({ tty: true, exists: () => false, read: () => '', ...over });

describe('launched_by', () => {
  const CASES: [Record<string, string>, LaunchedBy][] = [
    [{ CLAUDECODE: '1' }, LaunchedBy.ClaudeCode],
    [{ CLAUDECODE: '1', TERM_PROGRAM: 'vscode' }, LaunchedBy.ClaudeCode],
    [{ CURSOR_TRACE_ID: 'abc', TERM_PROGRAM: 'vscode' }, LaunchedBy.Cursor],
    [{ CURSOR_AGENT: '1' }, LaunchedBy.Cursor],
    [{ CODEX_SANDBOX: 'seatbelt' }, LaunchedBy.Codex],
    [{ CODEX_HOME: '/x' }, LaunchedBy.Codex],
    [{ GEMINI_CLI: '1' }, LaunchedBy.Gemini],
    [{ TERM_PROGRAM: 'vscode' }, LaunchedBy.VsCode],
    [{ TERM_PROGRAM: 'iTerm.app' }, LaunchedBy.Terminal],
    [{}, LaunchedBy.Terminal]
  ];

  it.each(CASES)('reads %j as %s', (env, expected) => {
    expect(runContextOf(env, probes()).launched_by).toBe(expected);
  });
});

describe('ci', () => {
  it.each([[{ CI: 'true' }], [{ GITHUB_ACTIONS: 'true' }], [{ GITLAB_CI: 'true' }], [{ BUILDKITE: 'true' }], [{ CIRCLECI: 'true' }], [{ JENKINS_URL: 'http://j' }], [{ TF_BUILD: 'True' }]])('is true for %j', (env) => {
    expect(runContextOf(env, probes()).ci).toBe(true);
  });

  it.each([[{}], [{ CI: '' }], [{ CI: '0' }], [{ CI: 'false' }]])('is false for %j', (env) => {
    expect(runContextOf(env, probes()).ci).toBe(false);
  });
});

describe('tty', () => {
  it('follows stdout', () => {
    expect(runContextOf({}, probes({ tty: true })).tty).toBe(true);
    expect(runContextOf({}, probes({ tty: false })).tty).toBe(false);
  });
});

describe('container', () => {
  it('is true when /.dockerenv exists', () => {
    expect(runContextOf({}, probes({ exists: (path) => path === '/.dockerenv' })).container).toBe(true);
  });

  it.each(['12:cpu:/docker/abc', '0::/kubepods/besteffort/pod1', '0::/system.slice/containerd.service'])('is true for the cgroup %j', (cgroup) => {
    expect(runContextOf({}, probes({ read: () => cgroup })).container).toBe(true);
  });

  it('is false on a plain host', () => {
    expect(runContextOf({}, probes({ read: () => '0::/user.slice/session-1.scope' })).container).toBe(false);
  });

  it('is false when the cgroup file is unreadable', () => {
    expect(
      runContextOf(
        {},
        probes({
          read: () => {
            throw new Error('ENOENT');
          }
        })
      ).container
    ).toBe(false);
  });
});

describe('privacy', () => {
  it('carries only the four fixed fields', () => {
    expect(Object.keys(runContextOf({ CLAUDECODE: '1', HOME: '/Users/me' }, probes())).sort()).toEqual(['ci', 'container', 'launched_by', 'tty']);
  });
});
