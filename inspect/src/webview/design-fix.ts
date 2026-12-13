import type { Problem } from './problem-pins';

export function driftFixPrompt(problem: Problem, route: string, file: string | null): string {
  const where = file === null ? '' : ` (${file})`;

  return [`Fix a design system problem on the page ${route}${where}.`, `${problem.label}: ${problem.text}`, ...(problem.src === null ? [] : [`Where: ${problem.src}`]), 'Use the shared tokens and components from the design system. Find the cause in the code and fix it.'].join('\n');
}

export function designFixPrompt(problem: Problem, route: string, file: string | null): string {
  const finding = problem.finding!;
  const where = file === null ? '' : ` (${file})`;

  return [
    `Fix a design problem on the page ${route}${where}.`,
    `Impeccable rule ${finding.rule}: ${finding.name}. ${finding.description}`,
    ...(problem.src === null ? [] : [`Where: ${problem.src}`]),
    ...(finding.selector === null ? [] : [`Selector: ${finding.selector}`]),
    ...(finding.snippet === '' ? [] : [`Found: ${finding.snippet}`]),
    'Follow DESIGN.md. Find the cause in the code and fix it.'
  ].join('\n');
}
