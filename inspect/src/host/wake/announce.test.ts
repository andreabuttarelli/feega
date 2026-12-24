import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openStep } from '../open-command';
import { ProposalState, type Proposal } from '../proposals/proposal';
import { Delivery, announce, commandOf, type Alert } from './announce';
import { Os } from './scheduler';

const alert: Alert = { title: 'Feega', body: 'developer: one line', link: 'http://localhost:5173/?proposal=abc12345' };

const QUOTES = `' ‘ ’ ‚ ‛ " “ ” \` $x $(y) ;`;

const proposal: Proposal = {
  id: 'abc12345',
  agent: `dev ${QUOTES}`,
  project: 'app',
  route: '/',
  line: `line ${QUOTES}`,
  variant: 'a',
  signal: { kind: 'new-commits', fingerprint: 'f' },
  state: ProposalState.Ready,
  at: '2026-12-24T00:00:00Z'
};

type Run = { command: string; args: string[]; env?: Record<string, string> };

async function announced(os: Os, delivery: Delivery): Promise<Run> {
  const runs: Run[] = [];
  const root = await mkdtemp(join(tmpdir(), 'announce-'));

  await announce({ os, root, exec: async (command, args, env) => void runs.push({ command, args, env }) }, proposal, delivery);

  return runs[0];
}

describe('opening a proposal link', () => {
  it.each(Object.values(Os))('goes through the shared open command on %s', (os) => {
    const [command, args] = openStep(os, alert.link);

    expect(commandOf[os][Delivery.Open](alert).argv).toEqual([command, ...args]);
  });
});

describe('the text of a notification', () => {
  const body = `${proposal.agent}: ${proposal.line}`;

  it('stays out of the script on macOS and arrives as its own argument', async () => {
    const { args } = await announced(Os.Mac, Delivery.Notify);

    expect(args).toContain(body);
    expect(args.filter((arg) => arg !== body).join(' ')).not.toContain(proposal.line);
  });

  it('stays out of the script on Windows and arrives through the environment, untouched', async () => {
    const { args, env } = await announced(Os.Windows, Delivery.Notify);

    expect(Object.values(env ?? {})).toEqual(expect.arrayContaining([body, 'Feega']));
    expect(args.join(' ')).not.toContain(proposal.line);
  });

  it('arrives as its own argument on Linux', async () => {
    const { args } = await announced(Os.Linux, Delivery.Notify);

    expect(args).toEqual(['Feega', body]);
  });
});
