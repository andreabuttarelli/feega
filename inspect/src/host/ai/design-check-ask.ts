import type { Finding } from '@feega/live-edit/turn-findings';

export type CheckAsk = { proposal: string | null; findings: Finding[] };

const LISTED = 20;
const BRIEF = 'Feega measured what you just changed against the design system of this project. For each item, fix it, or keep it and say why the value is wanted, in one or two sentences. Change nothing else.';

const titled = (count: number): string => (count === 1 ? 'Design check: 1 value is outside the design system.' : `Design check: ${count} values are outside the design system.`);

export function checkAsk({ findings }: CheckAsk): { text: string; brief: string } {
  const lines = findings.slice(0, LISTED).map((found) => `- ${found.file}:${found.line} ${found.message}`);
  const more = findings.length > LISTED ? [`- and ${findings.length - LISTED} more`] : [];

  return { text: [titled(findings.length), ...lines, ...more].join('\n'), brief: BRIEF };
}
