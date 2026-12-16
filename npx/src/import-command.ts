import { Verdict } from '../../cli/lib/figma-sites/report';
import type { Outcome, RunImport } from '../../cli/lib/figma-sites/run-import';

export type ImportCommand = Omit<RunImport, 'say'> & { say: (line: string) => void; run: (request: RunImport) => Promise<Outcome> };

export async function runImportCommand({ run, say, ...request }: ImportCommand): Promise<number> {
  try {
    const outcome = await run({ ...request, say: (line) => say(`feega: ${line}`) });
    outcome.lines.forEach((line) => say(`feega: ${line}`));

    return outcome.verdict === Verdict.Failed ? 1 : 0;
  } catch (error) {
    say(`feega: ${(error as Error).message}`);

    return 1;
  }
}
