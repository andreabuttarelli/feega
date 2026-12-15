const NOISE = [/^npm (warn|notice)\b/i, /^\s*at\s/, /^\s*$/];
const TELLING = /\b(error|failed|denied|unauthori[sz]ed|forbidden|not found|enoent|eacces|refused|timed? ?out|login)\b/i;

export function tellingLine(output: string): string {
  const lines = output.split(/\r?\n/).map((line) => line.trim()).filter((line) => !NOISE.some((noise) => noise.test(line)));

  return lines.findLast((line) => TELLING.test(line)) ?? lines.at(-1) ?? '';
}
