import { emitKeypressEvents } from 'node:readline';
import type { Menu } from './project-choice';

export enum Key {
  Up = 'up',
  Down = 'down',
  Enter = 'enter',
  Other = 'other'
}

export type MenuState = { index: number; count: number; done: boolean };

const MARKER = '❯ ';
const BLANK = '  ';
const CTRL_C = '\u0003';
const HIDE_CURSOR = '\u001b[?25l';
const SHOW_CURSOR = '\u001b[?25h';
const CLEAR_FROM_CURSOR = '\u001b[J';
const CANCELLED_EXIT = 130;

const STEPS: Record<Key, (state: MenuState) => MenuState> = {
  [Key.Up]: (s) => ({ ...s, index: (s.index + s.count - 1) % s.count }),
  [Key.Down]: (s) => ({ ...s, index: (s.index + 1) % s.count }),
  [Key.Enter]: (s) => ({ ...s, done: true }),
  [Key.Other]: (s) => s
};

const KEY_NAMES: Record<string, Key> = { up: Key.Up, down: Key.Down, return: Key.Enter, enter: Key.Enter };

export const menuStep = (state: MenuState, key: Key): MenuState => STEPS[key](state);

export const frameOf = ({ header, options }: Menu, index: number): string => [header, ...options.map((option, i) => `${i === index ? MARKER : BLANK}${option}`)].join('\n');

const upBy = (lines: number) => `\u001b[${lines}A\r`;

export function pickLine(menu: Menu, input: NodeJS.ReadStream = process.stdin, output: NodeJS.WriteStream = process.stdout): Promise<number> {
  return new Promise((resolve) => {
    let state: MenuState = { index: 0, count: menu.options.length, done: false };
    const height = menu.options.length;

    emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    output.write(`${HIDE_CURSOR}${frameOf(menu, state.index)}`);

    const onKey = (text: string | undefined, key: { name?: string; ctrl?: boolean } | undefined) => {
      if (text === CTRL_C) {
        output.write(`${SHOW_CURSOR}\n`);
        process.exit(CANCELLED_EXIT);
      }

      state = menuStep(state, KEY_NAMES[key?.name ?? ''] ?? Key.Other);
      output.write(`${upBy(height)}${CLEAR_FROM_CURSOR}${frameOf(menu, state.index)}`);
      if (!state.done) {
        return;
      }

      input.off('keypress', onKey);
      input.setRawMode(false);
      input.pause();
      output.write(`${SHOW_CURSOR}\n`);
      resolve(state.index);
    };

    input.on('keypress', onKey);
  });
}
