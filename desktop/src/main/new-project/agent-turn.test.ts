import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AgentEventKind, type AgentDeps, type AgentEvent, type AgentSession, type OpenAgent } from '../../../../inspect/src/host/ai/agent-session';
import { FailReason } from '../../../../packages/home-ui/src/new-project/model';
import { AgentFailure, agentTurn } from './agent-turn';

const LAUNCH = { command: 'unused', args: [] };
const SOON_MS = 30;
const LONG_MS = 5000;

type Script = (deps: AgentDeps, session: { closed: boolean; cwd: string }) => void;

const opener = (script: Script) => {
  const state = { closed: false, cwd: '' };
  const open: OpenAgent = async (_launch, deps) => {
    state.cwd = deps.cwd;
    const session: AgentSession = {
      id: 's',
      resumed: false,
      images: false,
      working: false,
      seen: () => 0,
      send: async () => script(deps, state),
      cancel: async () => undefined,
      answer: () => undefined,
      setMode: async () => undefined,
      setConfig: async () => undefined,
      close: () => void (state.closed = true),
      stop: () => undefined
    };

    return session;
  };

  return { open, state };
};

const say = (deps: AgentDeps, text: string, end: AgentEvent = { kind: AgentEventKind.Done, reason: 'end_turn' }) => {
  deps.emit({ kind: AgentEventKind.Text, text });
  deps.emit(end);
};

const turnOf = (script: Script, timeoutMs = LONG_MS) => {
  const { open, state } = opener(script);

  return { state, turn: agentTurn({ open, launch: LAUNCH, timeoutMs }) };
};

const fails = async (running: Promise<string>) => (await running.then(() => null, (error: unknown) => error)) as AgentFailure;

describe('agentTurn', () => {
  it('returns what the agent said and closes the session', async () => {
    const { turn, state } = turnOf((deps) => say(deps, '{"a":1}'));

    expect(await turn('go', new AbortController().signal)).toBe('{"a":1}');
    expect(state.closed).toBe(true);
  });

  it('runs the agent in an empty folder and removes it after', async () => {
    const { turn, state } = turnOf((deps) => say(deps, 'ok'));
    await turn('go', new AbortController().signal);

    expect(state.cwd).not.toBe('');
    expect(existsSync(state.cwd)).toBe(false);
  });

  it('ends the session at once when the person cancels', async () => {
    const control = new AbortController();
    const { turn, state } = turnOf(() => undefined);
    const running = fails(turn('go', control.signal));
    setTimeout(() => control.abort(), SOON_MS);
    const failure = await running;

    expect(failure.reason).toBe(FailReason.Cancelled);
    expect(state.closed).toBe(true);
  });

  it('does not start an agent for a request already cancelled', async () => {
    const control = new AbortController();
    control.abort();
    const { turn, state } = turnOf(() => undefined);

    expect((await fails(turn('go', control.signal))).reason).toBe(FailReason.Cancelled);
    expect(state.cwd).toBe('');
  });

  it('reports a timeout', async () => {
    const { turn, state } = turnOf(() => undefined, SOON_MS);
    const failure = await fails(turn('go', new AbortController().signal));

    expect(failure.reason).toBe(FailReason.Timeout);
    expect(state.closed).toBe(true);
  });

  it('reports an agent that died', async () => {
    const { turn } = turnOf((deps) => deps.emit({ kind: AgentEventKind.Failed, reason: 'the agent exited (1)' }));

    expect((await fails(turn('go', new AbortController().signal))).reason).toBe(FailReason.AgentGone);
  });

  it('reports an agent that is not signed in', async () => {
    const { turn } = turnOf((deps) => deps.emit({ kind: AgentEventKind.Failed, reason: 'Authentication required' }));

    expect((await fails(turn('go', new AbortController().signal))).reason).toBe(FailReason.NotSignedIn);
  });

  it('reports an agent that could not start', async () => {
    const turn = agentTurn({ open: async () => Promise.reject(new Error('spawn claude ENOENT')), launch: LAUNCH, timeoutMs: LONG_MS });

    expect((await fails(turn('go', new AbortController().signal))).reason).toBe(FailReason.AgentGone);
  });
});
