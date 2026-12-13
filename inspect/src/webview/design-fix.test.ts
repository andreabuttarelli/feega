import { expect, it } from 'vitest';
import { DesignSeverity } from '../host/design-audit/design-audit';
import { designFixPrompt } from './design-fix';
import { designProblems } from './problem-pins';

it('writes a prompt with the rule, the place and the snippet', () => {
  const [problem] = designProblems([{ rule: 'gradient-text', name: 'Gradient text', description: 'Use solid colours.', severity: DesignSeverity.Warning, category: 'slop', file: 'src/a.svelte', line: 4, selector: null, snippet: 'background-clip: text' }], {});
  const prompt = designFixPrompt(problem, '/pricing', 'src/a.svelte');
  expect(prompt).toContain('Impeccable rule gradient-text');
  expect(prompt).toContain('Where: src/a.svelte:4');
  expect(prompt).toContain('Found: background-clip: text');
});
