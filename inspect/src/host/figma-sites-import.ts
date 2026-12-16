import { join } from 'node:path';
import { Check } from '../../../cli/lib/figma-sites/import-site';
import { importUrlOf } from '../../../cli/lib/figma-sites/import-url';
import { folderNameOf } from '../../../cli/lib/figma-sites/project';
import { Verdict } from '../../../cli/lib/figma-sites/report';
import type { Outcome, RunImport } from '../../../cli/lib/figma-sites/run-import';

export interface ImportUi {
  askUrl(): Promise<string | undefined>;
  askParent(): Promise<string | undefined>;
  working(task: (say: (line: string) => void) => Promise<Outcome>): Promise<Outcome>;
  summary(lines: string[]): void;
  done(verdict: Verdict, dir: string): void;
  failed(message: string): void;
}

export type ImportFlow = { ui: ImportUi; run: (request: RunImport) => Promise<Outcome>; open: (dir: string) => Promise<void> };

export async function importFromFigmaSites({ ui, run, open }: ImportFlow): Promise<void> {
  const url = importUrlOf((await ui.askUrl()) ?? '');
  const parent = url ? await ui.askParent() : undefined;
  if (!url || !parent) {
    return;
  }

  const dir = join(parent, folderNameOf(url));
  try {
    const outcome = await ui.working((say) => run({ url, dir, cwd: parent, check: Check.Run, say }));
    ui.summary(outcome.lines);
    ui.done(outcome.verdict, dir);
    await open(dir);
  } catch (error) {
    ui.failed((error as Error).message);
  }
}

export const verdictMessage = (verdict: Verdict, dir: string): string => {
  if (verdict === Verdict.Failed) {
    return `Imported into ${dir}, but it does not match the original. See the Feega output for the side-by-side images.`;
  }

  return verdict === Verdict.Passed ? `Imported into ${dir}. Every page matches the original and loads nothing from Figma.` : `Imported into ${dir}.`;
};
