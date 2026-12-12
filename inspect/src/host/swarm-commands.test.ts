import { describe, expect, it } from 'vitest';
import { CmdKind, type Cmd } from '../swarm/command';
import { swarmCommands } from './swarm-commands';

const stop: Cmd = { kind: CmdKind.Stop };

describe('swarm commands to the view', () => {
  it('sends the command and resolves with the answer of the view', async () => {
    const sent: unknown[] = [];
    const commands = swarmCommands({ send: (id, cmd) => sent.push([id, cmd]), waitMs: 1000 });

    const reply = commands.ask(stop);
    const [[id]] = sent as [[number, Cmd]];
    commands.answer(id, { ok: true });

    expect(await reply).toEqual({ ok: true });
    expect(sent).toEqual([[id, stop]]);
  });

  it('gives up when the view does not answer', async () => {
    const commands = swarmCommands({ send: () => undefined, waitMs: 5 });

    expect(await commands.ask(stop)).toMatchObject({ ok: false });
  });

  it('ignores an answer nobody asked for', () => {
    expect(() => swarmCommands({ send: () => undefined, waitMs: 5 }).answer(99, { ok: true })).not.toThrow();
  });
});
