import type { Socket } from 'node:net';
import type { AgentEvent, Launch, McpServerSpec, Picture } from '../../ai/agent-session';
import type { Stance } from '../../ai/permission-policy';
import type { CostReading } from '../../usage/cost-ledger';
import type { TurnUsage } from '../../usage/tokens';
import type { AgentQuota } from '../../usage/quota';

export enum Op {
  Attach = 'attach',
  Send = 'send',
  Cancel = 'cancel',
  Steer = 'steer',
  Answer = 'answer',
  Mode = 'mode',
  Config = 'config',
  Policy = 'policy',
  Quota = 'quota',
  Detach = 'detach',
  Stop = 'stop',
  FileResult = 'file-result'
}

export enum Frame {
  Hello = 'hello',
  Record = 'record',
  Reply = 'reply',
  File = 'file',
  Failed = 'failed',
  Quota = 'quota',
  Cost = 'cost',
  Tokens = 'tokens'
}

export enum FileCall {
  Read = 'read',
  Write = 'write'
}

export type Command =
  | { op: Op.Attach; from: number; policy: Stance; relay: boolean }
  | { op: Op.Send; rid: number; prompt: string; images: Picture[]; policy: Stance }
  | { op: Op.Cancel; rid: number }
  | { op: Op.Steer; rid: number; prompt: string; images: Picture[] }
  | { op: Op.Answer; id: string; optionId: string | null }
  | { op: Op.Mode; rid: number; id: string }
  | { op: Op.Config; rid: number; id: string; value: string }
  | { op: Op.Policy; policy: Stance }
  | { op: Op.Quota; rid: number }
  | { op: Op.Detach }
  | { op: Op.Stop }
  | { op: Op.FileResult; id: number; content?: string; error?: string };

export type Hello = { pid: number; id: string; resumed: boolean; images: boolean; steers: boolean; limits?: boolean; working: boolean; last: number };

export type Message =
  | ({ frame: Frame.Hello } & Hello)
  | { frame: Frame.Record; n: number; event: AgentEvent }
  | { frame: Frame.Reply; rid: number; error?: string; code?: number; injected?: boolean; quota?: AgentQuota | null }
  | { frame: Frame.Quota; quota: AgentQuota }
  | { frame: Frame.Cost; cost: CostReading }
  | { frame: Frame.Tokens; turn: TurnUsage }
  | { frame: Frame.File; id: number; call: FileCall; path: string; from?: number; count?: number; content?: string }
  | { frame: Frame.Failed; reason: string };

export type SupervisorSpec = { chat: string; launch: Launch; cwd: string; resume: string | null; fork?: string | null; preferred: Record<string, string>; mcp: McpServerSpec[]; directories: string[]; denied?: string[]; policy: Stance; keepAwake?: boolean };

export const send = (socket: Socket, message: Command | Message) => {
  if (!socket.destroyed) {
    socket.write(`${JSON.stringify(message)}\n`);
  }
};

export const lines = (socket: Socket, onLine: (value: unknown) => void) => {
  let pending = '';
  socket.setEncoding('utf8');
  socket.on('data', (chunk: string) => {
    const parts = (pending + chunk).split('\n');
    pending = parts.pop() ?? '';
    parts.filter(Boolean).forEach((part) => {
      try {
        onLine(JSON.parse(part));
      } catch {
        return;
      }
    });
  });
};
