import type { Competitor } from '../build';
import { fact } from './fact';

const SITE = 'https://frontman.sh';
const PRICING = 'https://frontman.sh/pricing.md';
const FULL = 'https://frontman.sh/llms-full.txt';

export const FRONTMAN: Competitor = {
  slug: 'frontman',
  name: 'Frontman',
  forWhom: 'Frontman is an AI agent in your browser. Feega is a hand editor in your editor.',
  verdict:
    'Frontman and Feega are close: both open source, both work on your running app in development, and both write to your real source files. The difference is how you ask. In Frontman you click an element, describe the change and an AI agent edits the source. In Feega you set the value by hand with no model in the loop, and bring your own agent over MCP only when you want one. Pick Frontman to work by describing. Pick Feega to work by pointing.',
  facts: {
    what: fact('An open-source AI coding agent in the browser: click an element, describe the change, and it edits your source files', 'Frontman', SITE),
    where: fact('In the browser, on your running dev server; integrations for each framework', 'Frontman', SITE),
    price: fact('Hosted: €15 per seat a month or €150 a year, excluding VAT; free tier of 5 uses. Self-hosting has no Frontman fee', 'Frontman pricing', PRICING),
    openSource: fact('Client libraries and integrations are Apache-2.0; the server is AGPL-3.0', 'Frontman', SITE),
    frameworks: fact('Next.js, Astro, Vite, React, Vue, Svelte and SvelteKit; Remix, Nuxt and others are listed as coming soon', 'Frontman', SITE),
    writes: fact('Yes, it writes to your source files and triggers hot reload; changes go through your normal review. Dev mode only', 'Frontman', SITE),
    ai: fact('Bring your own key, with providers such as OpenAI, Anthropic and OpenRouter. You pay the provider; no credit system is described', 'Frontman', SITE),
    collab: fact('No live multi-user editing found; teammates review the resulting diff', 'Frontman', SITE)
  },
  pickThem: ['You want to describe changes in words.', 'You are on Next.js, Astro or Vite and want an AI agent in the browser.', 'You want a hosted option with a free tier.'],
  pickFeega: ['You would rather set a value than describe it.', 'You want no model call for a small edit.', 'You want flows, personas and CMS mode around the editor.'],
  beats: [
    {
      heading: 'Describe it or point at it',
      paragraphs: [
        'Frontman’s loop is: select an element, say what you want, and the agent changes the source. That is quick for changes that are easy to say and hard to measure.',
        'Feega’s loop is: select an element, set a number or a colour, and see the page move as you type.'
      ]
    },
    {
      heading: 'Where AI sits',
      paragraphs: [
        'In Frontman the AI agent is the editor, and you bring a model key and pay the provider.',
        'Feega ships no model. Its flows, personas and agent team run on the coding agent and login you already use, over MCP, so Feega adds no credits and no billing.'
      ]
    },
    {
      heading: 'Same shape, different price points',
      paragraphs: [
        'Frontman’s hosted plan is €15 per seat a month. Feega Cloud starts at €20 a month for the whole team, whatever its size. Frontman’s self-hosted option has no fee, and Feega’s editor is free.',
        'Feega’s paid part is Feega Cloud, from €20 a month for the whole team, with live links, real-time collaboration and unlimited editors.'
      ]
    }
  ],
  theirFlow: { title: 'Frontman', steps: ['Click an element', 'Describe the change', 'The agent edits source', 'Review the diff'] },
  cost: [
    'Frontman’s hosted plan is €15 per seat a month or €150 a year, excluding VAT, as of December 2026, and you pay your model provider separately. Self-hosting has no Frontman fee.',
    'Feega’s editor is free. Feega Cloud is from €20 a month for the whole team, with live links, real-time collaboration and unlimited editors.'
  ],
  mistakes: [
    { q: 'Judging on the licence line.', a: 'Both are open source. Frontman’s server is AGPL-3.0; Feega is Apache-2.0.' },
    { q: 'Forgetting the framework list.', a: 'Frontman lists some frameworks as coming soon, and Feega does not support Angular or Create React App. Check yours first.' }
  ],
  questions: [
    { q: 'Does Frontman need an AI key?', a: 'Yes, you bring one, per its site. Feega’s hand edits need none.' },
    { q: 'Does Frontman work in production?', a: 'No. Its site says production builds strip Frontman out.' }
  ],
  closing: 'Same idea, two ways in: tell an agent, or move it yourself.'
};
