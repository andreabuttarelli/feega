import { execFile } from 'node:child_process';
import { AcpId, loginStatusOf } from './acp-agents';

const STATUS_TIMEOUT_MS = 3000;

export type RunStatus = (binary: string, args: string[], env?: NodeJS.ProcessEnv) => Promise<string>;

export const runStatus: RunStatus = (binary, args, env) =>
  new Promise((resolve) => {
    execFile(binary, args, { timeout: STATUS_TIMEOUT_MS, env: { ...(env ?? process.env), FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } }, (_error, stdout, stderr) => resolve(`${stdout}${stderr}`));
  });

export async function loginByUse(id: AcpId, run: RunStatus = runStatus, env?: NodeJS.ProcessEnv): Promise<boolean> {
  const status = loginStatusOf(id);
  if (!status) {
    return false;
  }

  return status.byUse.test(await run(status.binary, status.args, env));
}
