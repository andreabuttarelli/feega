import { FRAME_ANCESTORS_HEADER, snippetOf } from '../../../src/lib/studio/snippet';
import type { HandoffFacts } from '../host/handoff-facts';

const FRAMEWORK_LABEL: Record<string, string> = { next: 'Next.js', astro: 'Astro', sveltekit: 'SvelteKit', html: 'plain HTML' };

const HEADER_PLACE: Record<string, string> = {
  'vercel-json': 'vercel.json, under "headers"',
  'next-config': 'the headers() function in the Next config',
  'headers-file': 'a _headers file in the public folder',
  'netlify-toml': 'netlify.toml, under [[headers]]',
  'svelte-hooks': 'src/hooks.server (set the response header in handle)'
};

const UNKNOWN_PROJECT = 'Work out the framework and host from the project files.';

const NOTHING_FOUND = 'Feega found no public address.';

const projectLine = ({ framework, headers }: HandoffFacts): string => {
  const label = framework ? FRAMEWORK_LABEL[framework] : null;
  const place = headers ? HEADER_PLACE[headers] : null;

  return label && place ? `This is a ${label} project. Put the header in ${place}.` : UNKNOWN_PROJECT;
};

const foundLine = ({ sites }: HandoffFacts): string =>
  sites.length ? `Feega detected: ${sites.map((site) => `${site.origin} (${site.source})`).join(', ')}.` : NOTHING_FOUND;

export const promptOf = (facts: HandoffFacts): string =>
  [
    'Set up Feega Studio on this project so my client can edit the live site.',
    `1. Add this script before the closing </body> of the root layout or every page, once:\n${snippetOf(facts.feega)}`,
    `2. Let Feega show the site: add this response header, merging with any existing frame-ancestors:\n${FRAME_ANCESTORS_HEADER(facts.feega)}`,
    projectLine(facts),
    `3. Tell me the live URL of this site, the public address people visit. ${foundLine(facts)}`,
    'Only edit files. Do not deploy, push or commit. Tell me what to deploy; Feega registers the site once I confirm the address.'
  ].join('\n\n');
