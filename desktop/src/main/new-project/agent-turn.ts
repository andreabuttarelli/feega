import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AgentErrorClass, agentErrorClass } from '../../../../inspect/src/host/ai/agent-error';
import type { Launch, OpenAgent } from '../../../../inspect/src/host/ai/agent-session';
import { CANCELLED, TIMED_OUT, runAgent } from '../../../../inspect/src/host/wake/wake-agent';
import { FailReason } from '../../../../packages/home-ui/src/new-project/model';

export type AgentTurn = (prompt: string, signal: AbortSignal) => Promise<string>;

export class AgentFailure extends Error {
  constructor(readonly reason: FailReason) {
    super(reason);
  }
}

export type TurnDeps = { open: OpenAgent; launch: Launch; timeoutMs: number };

const SCRATCH_PREFIX = 'feega-np-';
const NO_TOKEN_CAP = Number.MAX_SAFE_INTEGER;

export const reasonOf = (error: unknown): FailReason => {
  const message = error instanceof Error ? error.message : '';
  if (message === TIMED_OUT) {
    return FailReason.Timeout;
  }

  if (message === CANCELLED) {
    return FailReason.Cancelled;
  }

  return agentErrorClass(message) === AgentErrorClass.NotLoggedIn ? FailReason.NotSignedIn : FailReason.AgentGone;
};

export const agentTurn =
  ({ open, launch, timeoutMs }: TurnDeps): AgentTurn =>
  async (prompt, signal) => {
    if (signal.aborted) {
      throw new AgentFailure(FailReason.Cancelled);
    }
    const root = await mkdtemp(join(tmpdir(), SCRATCH_PREFIX));

    try {
      return await runAgent({ open, launch, mcp: [], root, timeoutMs, tokenCap: NO_TOKEN_CAP, signal }, prompt);
    } catch (error) {
      throw new AgentFailure(reasonOf(error));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  };
