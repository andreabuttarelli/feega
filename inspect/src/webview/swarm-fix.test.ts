import { describe, expect, it } from 'vitest';
import { Size } from './sizes';
import { swarmFixPrompt } from './swarm-fix';
import { Screen, Severity } from './swarm-scenario';

const finding = { id: 'marta:0', afterStep: 1, route: '/pricing', at: { x: 0.4, y: 0.3 }, note: "Couldn't find pricing from home in 2 clicks", severity: Severity.Friction, size: Size.Phone, persona: { id: 'marta', name: 'Marta', goal: 'wants the price', screen: Screen.Phone, color: '#ff6a1a', initial: 'M' } };

describe('swarmFixPrompt', () => {
  it('names the page, the file, who struggled and what happened, like a site check does', () => {
    expect(swarmFixPrompt(finding, 'src/routes/pricing/+page.svelte')).toBe(
      ['Fix a problem on the page /pricing (src/routes/pricing/+page.svelte).', "Problem: A test agent, Marta (wants the price), got stuck. Couldn't find pricing from home in 2 clicks", 'Seen on a phone screen.', 'Find the cause in the code and fix it.'].join('\n')
    );
  });

  it('leaves out the file and the phone when it has neither', () => {
    const prompt = swarmFixPrompt({ ...finding, size: Size.Desktop }, null);

    expect(prompt).toContain('the page /pricing.');
    expect(prompt).not.toContain('phone');
  });
});
