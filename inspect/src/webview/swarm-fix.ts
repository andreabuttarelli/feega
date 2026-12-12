import { Size } from './sizes';
import type { Noted } from './swarm-engine';

export function swarmFixPrompt(finding: Noted, file: string | null): string {
  const where = file === null ? '' : ` (${file})`;

  return [
    `Fix a problem on the page ${finding.route}${where}.`,
    `Problem: A test agent, ${finding.persona.name} (${finding.persona.goal}), got stuck. ${finding.note}`,
    ...(finding.size === Size.Phone ? ['Seen on a phone screen.'] : []),
    'Find the cause in the code and fix it.'
  ].join('\n');
}
