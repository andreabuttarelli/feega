import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Screen, VIEWPORT_WIDTH, reportOf, tableOf } from '../../../packages/site-grade/src/summary';
import type { Grade } from '../../../packages/site-grade/src/types';
import { Output } from '../args';

export type Graded = { grade: Grade; shot: Buffer };
export type OpenGrader = { grade: (url: string, viewport: number) => Promise<Graded>; close: () => Promise<void> };

type Score = { url: string; output: Output; out: string; say: (line: string) => void; open: () => Promise<OpenGrader> };

const SCREENS = [Screen.Desktop, Screen.Mobile] as const;

export async function runScore({ url, output, out, say, open }: Score): Promise<number> {
  let grader: OpenGrader | undefined;
  try {
    grader = await open();
    const desktop = await grader.grade(url, VIEWPORT_WIDTH[Screen.Desktop]);
    const mobile = await grader.grade(url, VIEWPORT_WIDTH[Screen.Mobile]);
    const shots = Object.fromEntries(SCREENS.map((screen) => [screen, join(out, `${screen}.png`)]));

    await mkdir(out, { recursive: true });
    await writeFile(shots[Screen.Desktop], desktop.shot);
    await writeFile(shots[Screen.Mobile], mobile.shot);

    const report = reportOf(url, desktop.grade, mobile.grade);
    say(output === Output.Json ? JSON.stringify({ ...report, shots }, null, 2) : `${tableOf(report)}\n\nscreenshots: ${out}`);

    return 0;
  } catch (error) {
    say(`feega: ${(error as Error).message}`);

    return 1;
  } finally {
    await grader?.close();
  }
}
