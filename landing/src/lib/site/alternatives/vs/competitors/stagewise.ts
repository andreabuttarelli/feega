import type { Competitor } from '../build';
import { NOT_STATED, fact } from './fact';

const SITE = 'https://stagewise.io';
const DOCS = 'https://docs.stagewise.io';
const REPO = 'https://github.com/stagewise-io/stagewise';
const ADE = 'https://ade.stagewise.io';

export const STAGEWISE: Competitor = {
  slug: 'stagewise',
  name: 'Stagewise',
  forWhom: 'Stagewise is an agent IDE with a built-in browser. Feega edits by hand in yours.',
  verdict:
    'Pick Stagewise if you want an open-source agent environment with its own browser, where you select DOM elements as context and the agent edits your files. Pick Feega if you already work in VS Code, Cursor or another editor and want to change a value by clicking, with the AI optional and your own. Stagewise puts an agent at the centre. Feega puts the page at the centre.',
  facts: {
    what: fact('An open-source agent orchestrator and IDE that runs locally, with a built-in browser to preview apps and select elements as agent context', 'Stagewise', SITE),
    where: fact('Its own desktop app, with a built-in browser engine', 'Stagewise docs', DOCS),
    price: fact(NOT_STATED, 'Stagewise', SITE),
    openSource: fact('Yes, AGPLv3', 'Stagewise on GitHub', REPO),
    frameworks: fact(NOT_STATED, 'Stagewise docs', DOCS),
    writes: fact('Agents read, write and modify files in your workspace, with inline diffs to accept, reject or undo', 'Stagewise docs', DOCS),
    ai: fact('Bring your own API key or subscription; OpenRouter works with one key, and local models are supported. No credits are mentioned', 'Stagewise on GitHub', REPO),
    collab: fact(NOT_STATED, 'Stagewise docs', DOCS)
  },
  pickThem: ['You want an agent-first IDE.', 'You want to bring any model, including local ones.', 'You are comfortable moving to a new app.'],
  pickFeega: ['You want to stay in your current editor.', 'You want to set values by hand.', 'You want collaboration and CMS mode.'],
  beats: [
    {
      heading: 'A new IDE, or your own',
      paragraphs: [
        'Stagewise describes itself as an agentic IDE that runs locally. Adopting it means working in its app, with its built-in browser.',
        'Feega installs as an extension in VS Code, Cursor, Windsurf or VSCodium, or runs with npx feega, so your editor and your settings stay.'
      ]
    },
    {
      heading: 'Selecting an element',
      paragraphs: [
        'In Stagewise, selecting an element gives the agent context, and the agent makes the edit. Its docs show inline diffs you can accept, reject or undo.',
        'In Feega, selecting an element opens its Properties, and your change is written to the file and line the element came from.'
      ]
    },
    {
      heading: 'Models and keys',
      paragraphs: [
        'Stagewise lets you connect your own keys or subscriptions, and its repo says local models work too. Its pages recommend a context of at least 150k tokens.',
        'Feega has no model setting for hand edits. For agent work it connects to the agent you already run, over MCP.'
      ]
    }
  ],
  theirFlow: { title: 'Stagewise', steps: ['Open the app', 'Select an element', 'Ask the agent', 'Accept the diff'] },
  cost: [
    'We did not find a price on the Stagewise pages we read, so we state none. You bring your own model keys, so model costs are yours.',
    'Feega’s editor is free. Feega Cloud is from €20 a month for the whole team, with live links, real-time collaboration and unlimited editors.'
  ],
  mistakes: [
    { q: 'Expecting a browser toolbar.', a: 'The current Stagewise pages describe an IDE with a built-in browser. Older descriptions of a toolbar may be out of date.' },
    { q: 'Ignoring the licence.', a: 'Stagewise is AGPLv3. Feega is Apache-2.0. Check what your company allows.' }
  ],
  questions: [
    { q: 'Is Stagewise free?', a: 'We found no price on its pages. It is open source and you bring your own model keys.' },
    { q: 'Which frameworks does Stagewise support?', a: 'The pages we read name none. Feega lists SvelteKit, React with Vite, Next.js, Vue, Nuxt, React Router 7, Astro and Vite.' }
  ],
  closing: 'Stagewise to work with an agent in a new app. Feega to edit by hand in the one you have.'
};
