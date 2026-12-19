import type { Socket } from 'node:net';
import type { AgentEvent, Launch, McpServerSpec, Picture } from '../../ai/agent-session';
import type { Policy } from '../../ai/permission-policy';

export enum Op {
  Attach = 'attach',
  Send = 'send',
  Cancel = 'cancel',
  Answer = 'answer',
  Mode = 'mode',
  Config = 'config',
  Policy = 'policy',
  Detach = 'detach',
  Stop = 'stop',
  FileResult = 'file-result'
}

export enum Frame {
  Hello = 'hello',
  Record = 'record',
  Reply = 'reply',
  File = 'file',
  Failed = 'failed'
}

export enum FileCall {
  Read = 'read',
  Write = 'write'
}

export type Command =
  | { op: Op.Attach; from: number; policy: Policy; relay: boolean }
  | { op: Op.Send; rid: number; prompt: string; images: Picture[]; policy: Policy }
  | { op: Op.Cancel; rid: number }
  | { op: Op.Answer; id: string; optionId: string | null }
  | { op: Op.Mode; rid: number; id: string }
  | { op: Op.Config; rid: number; id: string; value: string }
  | { op: Op.Policy; policy: Policy }
  | { op: Op.Detach }
  | { op: Op.Stop }
  | { op: Op.FileResult; id: number; content?: string; error?: string };

export type Hello = { pid: number; id: string; resumed: boolean; images: boolean; working: boolean; last: number };

export type Message =
  | ({ frame: Frame.Hello } & Hello)
  | { frame: Frame.Record; n: number; event: AgentEvent }
  | { frame: Frame.Reply; rid: number; error?: string }
  | { frame: Frame.File; id: number; call: FileCall; path: string; from?: number; count?: number; content?: string }
  | { frame: Frame.Failed; reason: string };

export type SupervisorSpec = { chat: string; launch: Launch; cwd: string; resume: string | null; preferred: Record<string, string>; mcp: McpServerSpec[]; directories: string[]; policy: Policy };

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
