import { expect, it } from 'vitest';
import { DesignSeverity } from '../host/design-audit/design-audit';
import { designFixPrompt } from './design-fix';
import { buttonProblems, designProblems } from './problem-pins';
import { driftFixPrompt } from './design-fix';


it('writes a prompt with the rule, the place and the snippet', () => {
  const [problem] = designProblems([{ rule: 'gradient-text', name: 'Gradient text', description: 'Use solid colours.', severity: DesignSeverity.Warning, category: 'slop', file: 'src/a.svelte', line: 4, selector: null, snippet: 'background-clip: text' }], {});
  const prompt = designFixPrompt(problem, '/pricing', 'src/a.svelte');
  expect(prompt).toContain('Impeccable rule gradient-text');
  expect(prompt).toContain('Where: src/a.svelte:4');
  expect(prompt).toContain('Found: background-clip: text');
});

it('writes a drift prompt that names the shared button', () => {
  const [problem] = buttonProblems([{ file: 'src/a.svelte', line: 12, col: 3, tag: 'button', label: 'Buy now', variant: null, differences: [], context: '' }]);
  expect(driftFixPrompt(problem, '/pricing', null)).toContain('does not use the shared Button');
});
