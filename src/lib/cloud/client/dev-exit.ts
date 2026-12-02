export type DevExit = { code: number; tail: string };

export const EXIT_EVENT = 'feega-exit';

const TAIL_LINES = 20;

export const tailOf = (text: string, lines = TAIL_LINES) =>
  text
    .split('\n')
    .filter((line) => line.trim())
    .slice(-lines)
    .join('\n');

export async function watchExit(proc: { exit: Promise<number> }, logText: () => string, onExit: (exit: DevExit) => void) {
  const code = await proc.exit;
  onExit({ code, tail: tailOf(logText()) });
}
