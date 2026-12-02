import { delimiter } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GLOBAL_COMMAND, Install, QUESTION, commandOf, offerGlobal, onPath } from './global-command';

function setup(answer: string, { interactive = true, stored = Install.Unasked, installs = true } = {}) {
  const said: string[] = [];
  const asked: string[] = [];
  const ran: number[] = [];
  let store = stored;
  const deps = {
    interactive,
    store: { read: () => store, write: (value: Install) => void (store = value) },
    ask: async (question: string) => (asked.push(question), answer),
    install: async () => (ran.push(1), installs),
    say: (line: string) => void said.push(line)
  };
  return { deps, said, asked, ran, stored: () => store };
}

describe('offerGlobal', () => {
  it('asks an explicit question that names the command it runs', async () => {
    const run = setup('n');

    await offerGlobal(run.deps);

    expect(run.asked).toEqual([QUESTION]);
    expect(QUESTION).toContain('npm i -g feega');
    expect(QUESTION).toContain('[y/N]');
  });

  it.each(['', 'n', 'no', 'maybe', 'Y please'])('installs nothing when the answer is %j', async (answer) => {
    const run = setup(answer);

    await offerGlobal(run.deps);

    expect(run.ran).toEqual([]);
    expect(run.stored()).toBe(Install.Declined);
    expect(run.said.join('\n')).toContain('npm i -g feega');
  });

  it.each(['y', 'Y', 'yes', ' YES '])('installs on the explicit %j', async (answer) => {
    const run = setup(answer);

    await offerGlobal(run.deps);

    expect(run.ran).toEqual([1]);
    expect(run.stored()).toBe(Install.Installed);
  });

  it('remembers a failed install as declined and shows the manual command', async () => {
    const run = setup('y', { installs: false });

    await offerGlobal(run.deps);

    expect(run.stored()).toBe(Install.Declined);
    expect(run.said.join('\n')).toContain('npm i -g feega');
  });

  it('asks once: a stored answer is never asked again', async () => {
    for (const stored of [Install.Declined, Install.Installed]) {
      const run = setup('y', { stored });

      await offerGlobal(run.deps);

      expect(run.asked).toEqual([]);
    }
  });

  it('never asks without a terminal or in CI', async () => {
    const run = setup('y', { interactive: false });

    await offerGlobal(run.deps);

    expect(run.asked).toEqual([]);
    expect(run.stored()).toBe(Install.Unasked);
  });
});

describe('commandOf', () => {
  it('is npx feega until the global command is known', () => {
    expect(commandOf(Install.Unasked, false)).toBe('npx feega');
    expect(commandOf(Install.Declined, false)).toBe('npx feega');
  });

  it('is feega once installed or found on the PATH', () => {
    expect(commandOf(Install.Installed, false)).toBe(GLOBAL_COMMAND);
    expect(commandOf(Install.Declined, true)).toBe(GLOBAL_COMMAND);
  });
});

describe('onPath', () => {
  it('looks for the command in every PATH folder', () => {
    const exists = (path: string) => path === '/usr/local/bin/feega';

    expect(onPath(['/usr/bin', '/usr/local/bin'].join(delimiter), exists)).toBe(true);
    expect(onPath('/usr/bin', exists)).toBe(false);
  });
});
