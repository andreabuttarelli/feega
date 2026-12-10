import { plain } from './dev-output';

const FIRST_SERVER_ERROR = 500;
const ERROR_TAIL = 6;
const ERROR_LINE = /error|failed|cannot|exception|required|undefined|throw/i;

export const isServerError = (status: number): boolean => status >= FIRST_SERVER_ERROR;

export function appErrorReport(status: number, output: string): string {
  const lines = plain(output)
    .split('\n')
    .map((line) => line.trimEnd())
    .filter(Boolean);
  const first = lines.findIndex((line) => ERROR_LINE.test(line));
  const tail = first < 0 ? [] : lines.slice(first, first + ERROR_TAIL);
  const head = `The app answers with HTTP ${status}.`;

  return tail.length ? `${head}\n${tail.join('\n')}\nFix it and the page reloads.` : `${head} The dev server printed no error. Fix it and the page reloads.`;
}
