import { describe, expect, it } from 'vitest';
import { Code, type HandoffFacts } from '../host/handoff-facts';
import { promptOf } from './handoff-prompt';

const facts = (over: Partial<HandoffFacts> = {}): HandoffFacts => ({ site: null, sites: [], studio: null, role: 'admin', code: Code.Missing, keyNames: [], framework: 'next', headers: 'vercel-json', feega: 'https://oh.feega.app', ...over });

describe('promptOf', () => {
  it('asks for the script and the frame-ancestors header with the real values', () => {
    const prompt = promptOf(facts());

    expect(prompt).toContain('<script src="https://oh.feega.app/feega-site.js" defer></script>');
    expect(prompt).toContain('Content-Security-Policy: frame-ancestors https://oh.feega.app');
  });

  it('names the framework and where the header goes', () => {
    expect(promptOf(facts())).toContain('Next.js');
    expect(promptOf(facts())).toContain('vercel.json');
    expect(promptOf(facts({ framework: 'astro', headers: 'netlify-toml' }))).toContain('netlify.toml');
    expect(promptOf(facts({ framework: 'sveltekit', headers: 'svelte-hooks' }))).toContain('hooks.server');
  });

  it('an unknown framework says so and lets the agent work it out', () => {
    expect(promptOf(facts({ framework: null, headers: null }))).toContain('Work out the framework and host from the project files.');
  });

  it('tells the agent what Feega detected, with sources', () => {
    const prompt = promptOf(facts({ sites: [{ origin: 'https://a.com', source: 'astro.config.mjs' }, { origin: 'https://b.com', source: 'package.json' }] }));

    expect(prompt).toContain('https://a.com (astro.config.mjs)');
    expect(prompt).toContain('https://b.com (package.json)');
  });

  it('asks for the live address when nothing was detected, and for no deploy', () => {
    const prompt = promptOf(facts());

    expect(prompt).toContain('Feega found no public address.');
    expect(prompt).toContain('Tell me the live URL');
    expect(prompt).toContain('Do not deploy');
  });
});
