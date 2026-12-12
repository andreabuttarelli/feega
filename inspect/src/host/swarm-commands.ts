import type { Cmd, CmdReply } from '../swarm/command';

const NO_ANSWER = 'Feega did not answer. Open Flows in the editor and try again.';

export type CommandDeps = { send: (id: number, cmd: Cmd) => void; waitMs: number };

export function swarmCommands({ send, waitMs }: CommandDeps) {
  const waiting = new Map<number, (reply: CmdReply) => void>();
  let counter = 0;

  return {
    ask(cmd: Cmd): Promise<CmdReply> {
      const id = ++counter;

      return new Promise((resolve) => {
        const timer = setTimeout(() => (waiting.delete(id), resolve({ ok: false, error: NO_ANSWER })), waitMs);
        waiting.set(id, (reply) => (clearTimeout(timer), resolve(reply)));
        send(id, cmd);
      });
    },
    answer(id: number, reply: CmdReply) {
      waiting.get(id)?.(reply);
      waiting.delete(id);
    }
  };
}
