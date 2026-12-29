import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { BranchOutcome } from '../../messages';
import { AcpId } from '../ai/acp-agents';
import { aiChat, type ChatRecord, type ChatRuns } from '../ai/ai-chat';
import { imageStore } from '../ai/image-store';
import { openAcpAgent } from '../ai/acp-session';
import type { Adapters } from '../ai/adapters';
import type { OpenAgent } from '../ai/agent-session';
import { Policy } from '../ai/permission-policy';
import type { GitRun } from '../git-panel';
import { nodeGit } from '../node-git';
import { gitBranches } from './git-branches';
import { switchGate } from './switch-gate';

const FAKE = fileURLToPath(new URL('../ai/fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 5000;
const IMAGE_CAP_BYTES = 1024 * 1024;
const BUSY = "Feego is still working here. Try again when it's done.";
const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };

const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const made: string[] = [];
const chats: { close: () => void }[] = [];

function repo() {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-switch-')));
  made.push(parent);
  const top = join(parent, 'site');
  mkdirSync(join(top, 'src'), { recursive: true });
  sh(top, 'init', '-q', '-b', 'main');
  writeFileSync(join(top, 'src/a.txt'), 'a\n');
  sh(top, 'add', '-A');
  sh(top, 'commit', '-q', '-m', 'first');
  sh(top, 'checkout', '-q', '-b', 'feat');
  writeFileSync(join(top, 'src/a.txt'), 'feat\n');
  sh(top, 'commit', '-q', '-am', 'feat');
  sh(top, 'checkout', '-q', 'main');

  return { parent, top };
}

function setupChat({ root, gate, runs, onSend }: { root: string; gate: ReturnType<typeof switchGate>; runs?: ChatRuns; onSend?: () => void }) {
  let stored: ChatRecord[] = [];
  let clock = 1000;
  let ids = 0;
  const adapters: Adapters = { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [], env: {} }), runtime: () => ({ kind: 'private' }) };
  const open: OpenAgent = async (launch, deps) => {
    const session = await openAcpAgent({ command: process.execPath, args: [FAKE] }, deps);

    return onSend ? { ...session, send: (prompt, images) => (onSend(), session.send(prompt, images)) } : session;
  };
  const chat = aiChat({
    root: () => root,
    gate,
    env: () => ({ path: ['/bin'], home: '/h', exists: (path) => path === '/bin/opencode', appName: '', extensions: [] }),
    open,
    confirm: async () => true,
    where: () => 'project: /work/app',
    view: () => null,
    review: async () => null,
    adapters,
    post: () => undefined,
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => Policy.Ask, set: () => undefined, runnerAuto: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: () => ++clock,
    newId: () => `chat-${++ids}`,
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(dirname(root), 'images'), maxBytes: IMAGE_CAP_BYTES }),
    mcp: () => [],
    agents: async () => [],
    runs,
    idleMs: 60_000
  });
  chats.push(chat);

  return chat;
}

afterEach(() => {
  chats.splice(0).forEach((chat) => chat.close());
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('git switch while Feego works', () => {
  it('refuses switching branch and checking out a commit while a chat works in this folder', async () => {
    const { top } = repo();
    const gate = switchGate();
    const chat = setupChat({ root: top, gate });
    await chat.start(AcpId.OpenCode);
    void chat.send('wait', null);
    await eventually(() => chat.rows().some((row) => row.running));
    const git = gitBranches({ run: nodeGit(top, ENV), gate, working: (caller) => chat.working(caller) });

    expect(await git.switchBranch('feat')).toEqual({ outcome: BranchOutcome.Dirty, text: BUSY });
    expect(sh(top, 'branch', '--show-current')).toBe('main');
    expect(await git.checkoutCommit(sh(top, 'rev-parse', 'HEAD'))).toEqual({ outcome: BranchOutcome.Dirty, text: BUSY });
    expect(sh(top, 'branch', '--show-current')).toBe('main');
  });

  it('still creates a branch while a chat works in this folder', async () => {
    const { top } = repo();
    const gate = switchGate();
    const chat = setupChat({ root: top, gate });
    await chat.start(AcpId.OpenCode);
    void chat.send('wait', null);
    await eventually(() => chat.rows().some((row) => row.running));
    const git = gitBranches({ run: nodeGit(top, ENV), gate, working: (caller) => chat.working(caller) });

    expect(await git.createBranch('fresh')).toEqual({ outcome: BranchOutcome.Done, text: 'Created fresh from main and switched to it.' });
    expect(sh(top, 'branch', '--show-current')).toBe('fresh');
  });

  it('allows switching while the busy chat works in its own worktree', async () => {
    const { parent, top } = repo();
    const worktree = join(parent, 'site-agent');
    sh(top, 'branch', 'agent');
    sh(top, 'worktree', 'add', '-q', worktree, 'agent');
    const gate = switchGate();
    const runs: ChatRuns = { begin: async () => null, attach: () => undefined, dirOf: () => worktree, began: () => undefined, ended: async () => undefined, reject: async () => undefined };
    const chat = setupChat({ root: top, gate, runs });
    await chat.start(AcpId.OpenCode);
    void chat.send('wait', null);
    await eventually(() => chat.rows().some((row) => row.running));
    const git = gitBranches({ run: nodeGit(top, ENV), gate, working: (caller) => chat.working(caller) });

    expect(await git.switchBranch('feat')).toEqual({ outcome: BranchOutcome.Done, text: 'Switched to feat.' });
    expect(sh(top, 'branch', '--show-current')).toBe('feat');
  });

  it('lets a chat switch in its own turn but refuses another chat working here', async () => {
    const { top } = repo();
    const gate = switchGate();
    const chat = setupChat({ root: top, gate });
    await chat.start(AcpId.OpenCode);
    void chat.send('wait', null);
    await eventually(() => chat.rows().some((row) => row.running));
    const id = chat.rows()[0]!.id;
    const git = gitBranches({ run: nodeGit(top, ENV), gate, working: (caller) => chat.working(caller) });

    expect(await git.switchBranch('feat', 'another-chat')).toEqual({ outcome: BranchOutcome.Dirty, text: BUSY });
    expect(await git.switchBranch('feat', id)).toEqual({ outcome: BranchOutcome.Done, text: 'Switched to feat.' });
  });

  it('starts a turn made during the switch only after the switch ends', async () => {
    const { top } = repo();
    const gate = switchGate();
    let released = false;
    let branchAtSend: string | null = null;
    let sentWhileSwitching = false;
    const chat = setupChat({
      root: top,
      gate,
      onSend: () => {
        branchAtSend = sh(top, 'branch', '--show-current');
        if (!released) {
          sentWhileSwitching = true;
        }
      }
    });
    await chat.start(AcpId.OpenCode);
    const runGit = nodeGit(top, ENV);
    let startSwitch!: () => void;
    let releaseSwitch!: () => void;
    const started = new Promise<void>((resolve) => (startSwitch = resolve));
    const blocked = new Promise<void>((resolve) => (releaseSwitch = resolve));
    const run: GitRun = async (args) => {
      if (args[0] === 'switch' && args[1] === 'feat') {
        startSwitch();
        await blocked;
      }

      return runGit(args);
    };
    const git = gitBranches({ run, gate, working: (caller) => chat.working(caller) });
    const switching = git.switchBranch('feat');
    await started;
    const sending = chat.send('echo during', null);
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(sentWhileSwitching).toBe(false);
    expect(branchAtSend).toBeNull();
    expect(sh(top, 'branch', '--show-current')).toBe('main');
    released = true;
    releaseSwitch();
    expect(await switching).toEqual({ outcome: BranchOutcome.Done, text: 'Switched to feat.' });
    expect(await sending).toEqual({ reply: 'echo during' });
    expect(sentWhileSwitching).toBe(false);
    expect(branchAtSend).toBe('feat');
  });

  it('releases the gate when the switch fails', async () => {
    const { parent, top } = repo();
    const worktree = join(parent, 'site-feat');
    sh(top, 'worktree', 'add', '-q', worktree, 'feat');
    const gate = switchGate();
    const chat = setupChat({ root: top, gate });
    await chat.start(AcpId.OpenCode);
    const git = gitBranches({ run: nodeGit(top, ENV), gate, working: (caller) => chat.working(caller) });

    expect((await git.switchBranch('feat')).outcome).toBe(BranchOutcome.Failed);
    expect(await chat.send('echo after', null)).toEqual({ reply: 'echo after' });
  });
});
