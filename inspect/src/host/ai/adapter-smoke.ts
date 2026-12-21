import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import type { Launch } from './agent-session';

const SMOKE_TIMEOUT_MS = 30_000;
const PROTOCOL_VERSION = 1;
const MODEL_CATEGORY = 'model';

type Reply = { id?: number; result?: { configOptions?: { category?: string; options?: unknown[] }[]; models?: { availableModels?: unknown[] } }; error?: unknown };

export const smokeTest = (launch: Launch): Promise<boolean> =>
  new Promise((resolve) => {
    const child = spawn(launch.command, launch.args, { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, ...launch.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
    const waiting = new Map<number, (reply: Reply) => void>();
    let pending = '';
    let next = 0;

    const finish = (ok: boolean) => {
      clearTimeout(timer);
      child.kill();
      resolve(ok);
    };

    const call = (method: string, params: object): Promise<Reply> =>
      new Promise((answer) => {
        const id = ++next;
        waiting.set(id, answer);
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
      });

    const listsModels = (reply: Reply): boolean => {
      const options = reply.result?.configOptions?.find((option) => option.category === MODEL_CATEGORY)?.options ?? reply.result?.models?.availableModels ?? [];

      return !reply.error && options.length > 0;
    };

    const timer = setTimeout(() => finish(false), SMOKE_TIMEOUT_MS);
    child.on('error', () => finish(false));
    child.on('exit', () => finish(false));
    child.stdin.on('error', () => finish(false));
    child.stdout.on('data', (chunk: Buffer) => {
      const lines = (pending + chunk).split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) {
        try {
          const reply = JSON.parse(line) as Reply;
          if (reply.id !== undefined) {
            waiting.get(reply.id)?.(reply);
          }
        } catch {
          continue;
        }
      }
    });

    void call('initialize', { protocolVersion: PROTOCOL_VERSION, clientCapabilities: {} })
      .then((hello) => (hello.error ? false : call('session/new', { cwd: tmpdir(), mcpServers: [] }).then(listsModels)))
      .then(finish);
  });
