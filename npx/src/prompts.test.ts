import { describe, expect, it } from 'vitest';
import { Terminal, askApp, askScript, type PromptIo } from './prompts';

const APPS = [
  { label: 'code/blog-vite', app: '/w/code/blog-vite' },
  { label: 'code/shop-next', app: '/w/code/shop-next' }
];

function io(terminal: Terminal, answers: string[] = []) {
  const said: string[] = [];
  const asked: string[] = [];
  const prompts: PromptIo = {
    terminal,
    say: (line) => said.push(line),
    ask: async (question) => {
      asked.push(question);
      if (!answers.length) {
        throw new Error('no more answers');
      }

      return answers.shift()!;
    }
  };

  return { prompts, said, asked };
}

describe('several apps in one folder', () => {
  it('without a terminal prints the commands to run and asks nothing', async () => {
    const t = io(Terminal.None);

    const app = await askApp(t.prompts, APPS);

    expect(app).toBeNull();
    expect(t.asked).toEqual([]);
    expect(t.said).toEqual(['feega: several apps here. Open one with:\n  npx feega ./code/blog-vite\n  npx feega ./code/shop-next']);
  });

  it('in a terminal lists them and picks by number', async () => {
    const t = io(Terminal.Tty, ['2']);

    expect(await askApp(t.prompts, APPS)).toBe('/w/code/shop-next');
    expect(t.said).toEqual(['  1) code/blog-vite', '  2) code/shop-next']);
  });

  it('in a terminal picks by name', async () => {
    expect(await askApp(io(Terminal.Tty, ['code/blog-vite']).prompts, APPS)).toBe('/w/code/blog-vite');
  });

  it('a number outside the list says why and asks again', async () => {
    const t = io(Terminal.Tty, ['9', '1']);

    expect(await askApp(t.prompts, APPS)).toBe('/w/code/blog-vite');
    expect(t.said).toContain('"9" is not in the list. Pick 1–2');
  });

  it('an empty answer leaves without a word', async () => {
    const t = io(Terminal.Tty, ['']);

    expect(await askApp(t.prompts, APPS)).toBeNull();
    expect(t.said.join('\n')).not.toContain('No app found');
  });
});

describe('an app without a dev script', () => {
  it('without a terminal asks nothing and prints nothing: the refusal says why', async () => {
    const t = io(Terminal.None);

    expect(await askScript(t.prompts, ['build'], 'lib')).toBeNull();
    expect(t.said).toEqual([]);
    expect(t.asked).toEqual([]);
  });

  it('in a terminal picks one of its scripts', async () => {
    const t = io(Terminal.Tty, ['2']);

    expect(await askScript(t.prompts, ['build', 'serve:local'], 'lib')).toBe('serve:local');
    expect(t.said[0]).toBe('feega: lib has no dev script. Which one starts the app?');
  });

  it('a number outside the list says why and asks again', async () => {
    const t = io(Terminal.Tty, ['5', 'build']);

    expect(await askScript(t.prompts, ['build', 'test'], 'lib')).toBe('build');
    expect(t.said).toContain('"5" is not in the list. Pick 1–2');
  });

  it('with no scripts asks for the command', async () => {
    const t = io(Terminal.Tty, ['node server.js']);

    expect(await askScript(t.prompts, [], 'lib')).toBe('node server.js');
    expect(t.asked).toEqual(['feega: lib has no dev script. Command that starts the app? ']);
  });
});
