import type { ChildProcess } from 'node:child_process';

export type Exit = { code: number | null; signal: NodeJS.Signals | null };

export const exitReporter = (child: ChildProcess) => (then: (exit: Exit) => void) => void child.once('exit', (code, signal) => then({ code, signal }));
