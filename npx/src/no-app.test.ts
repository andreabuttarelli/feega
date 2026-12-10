import { describe, expect, it } from 'vitest';
import { Stack } from '../../cli/lib/scaffold/stacks';
import { Template } from '../../cli/lib/scaffold/templates';
import { NoAppAction, choiceAt, noAppAction, noAppMenu, notInList, resolveNoApp, type NoAppIo, type Opened } from './no-app';

const REASON = 'Looked here and 3 levels down, found no web app.';

function session(answers: string[], opened: Record<string, Opened> = {}) {
  const said: string[] = [];
  const asked: string[] = [];
  const io = {
    ask: async (question: string) => {
      asked.push(question);
      if (!answers.length) {
        throw new Error('no more answers');
      }

      return answers.shift()!;
    },
    say: (line: string) => said.push(line),
    ports: {},
    catalog: async () => ({}),
    open: async (dir: string): Promise<Opened> => opened[dir] ?? { reason: `${dir} does not exist` }
  } as unknown as NoAppIo;

  return { io, said, asked };
}

describe('no app here', () => {
  it('the menu opens with what was found and offers the two options', () => {
    expect(noAppMenu(REASON)).toBe(`${REASON}\n  1. Open another folder\n  2. Make a new app here`);
  });

  it('1 opens another folder', () => {
    expect(noAppAction('1')).toBe(NoAppAction.OpenFolder);
  });

  it('2 makes a new app', () => {
    expect(noAppAction(' 2 ')).toBe(NoAppAction.NewApp);
  });

  it('an empty answer leaves', () => {
    expect(noAppAction('  ')).toBe(NoAppAction.Leave);
  });

  it('a number outside the list is not a choice', () => {
    expect(noAppAction('3')).toBe(NoAppAction.Invalid);
    expect(noAppAction('9')).toBe(NoAppAction.Invalid);
  });

  it('a choice is picked by number or by value', () => {
    const stacks = Object.values(Stack);
    expect(choiceAt(stacks, '1')).toBe(Stack.ReactVite);
    expect(choiceAt(stacks, Stack.Astro)).toBe(Stack.Astro);
    expect(choiceAt(stacks, '')).toBe(Stack.ReactVite);
    expect(choiceAt(stacks, '99')).toBeNull();
    expect(choiceAt(Object.values(Template), '2')).toBe(Object.values(Template)[1]);
  });
});

describe('a wrong answer says why and asks again', () => {
  it('a number that is not in the list', () => {
    expect(notInList('9', 2)).toBe('"9" is not in the list. Pick 1–2');
    expect(notInList(' 0 ', 3)).toBe('"0" is not in the list. Pick 1–3');
    expect(notInList('2', 1)).toBe('"2" is not in the list. Pick 1');
  });

  it('the menu asks again after a number outside it, and never says no app was found', async () => {
    const { io, said } = session(['9', '']);

    const root = await resolveNoApp(io, '/work', REASON);

    expect(root).toBeNull();
    expect(said).toContain('"9" is not in the list. Pick 1–2');
    expect(said.join('\n')).not.toContain('No app found');
  });

  it('a folder that does not exist says so and asks for another', async () => {
    const { io, said, asked } = session(['1', '/x/y', '/real'], { '/real': { root: '/real/app' } });

    const root = await resolveNoApp(io, '/work', REASON);

    expect(root).toBe('/real/app');
    expect(said).toContain('/x/y does not exist');
    expect(asked.filter((question) => question === 'Folder path: ')).toHaveLength(2);
  });

  it('a folder with no app says what was found there', async () => {
    const { io, said } = session(['1', '/empty', ''], { '/empty': { reason: 'Found a Python project.' } });

    const root = await resolveNoApp(io, '/work', REASON);

    expect(root).toBeNull();
    expect(said).toContain('Found a Python project.');
  });

  it('a relative folder is read from where Feega runs', async () => {
    const { io } = session(['1', 'code/app'], { '/work/code/app': { root: '/work/code/app' } });

    expect(await resolveNoApp(io, '/work', REASON)).toBe('/work/code/app');
  });

  it('a framework outside the list asks again', async () => {
    const { io, said } = session(['2', '99']);

    await expect(resolveNoApp(io, '/work', REASON)).rejects.toThrow('no more answers');

    expect(said).toContain(notInList('99', Object.values(Stack).length));
  });
});
