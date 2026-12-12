import { SUGGESTED } from './swarm-setup';
import type { GoalRow } from './swarm-setup';

export const EXAMPLE_PROMPT = 'Test the signup with 3 personas: a skeptical founder on desktop, a designer on phone, a PM in a hurry';

export const DEMO_ROWS: GoalRow[] = SUGGESTED.map((one) => ({ goal: one.goal, screen: one.screen }));

export const personaPrompt = (slugs: string[]): string => `Test my app with my saved personas: call feega_swarm_start with slugs ${JSON.stringify(slugs)}.`;
