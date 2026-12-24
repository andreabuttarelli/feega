import { spawn } from 'node:child_process';
import { AcpId } from '../../../../inspect/src/host/ai/acp-agents';

const SIGN_IN_TIMEOUT_MS = 300_000;

type SignIn = { command: string; args: string[] };

const SIGN_IN: Partial<Record<AcpId, SignIn>> = {
  [AcpId.Claude]: { command: 'claude', args: ['auth', 'login'] },
  [AcpId.Codex]: { command: 'codex', args: ['login'] },
  [AcpId.Cursor]: { command: 'cursor-agent', args: ['login'] }
};

export const canSignIn = (id: string): boolean => SIGN_IN[id as AcpId] !== undefined;

export const signIn = (id: string, env: NodeJS.ProcessEnv): Promise<boolean> => {
  const way = SIGN_IN[id as AcpId];
  if (!way) {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    const child = spawn(way.command, way.args, { env, stdio: 'ignore', timeout: SIGN_IN_TIMEOUT_MS });
    child.on('error', () => resolve(false));
    child.on('close', (code) => resolve(code === 0));
  });
};
