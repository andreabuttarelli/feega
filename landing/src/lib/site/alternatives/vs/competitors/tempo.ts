import type { Competitor } from '../build';
import { NOT_STATED, fact } from './fact';

const DOCS = 'https://docs.tempo.new';
const QUICK = 'https://docs.tempo.new/guides/quick-start.md';

export const TEMPO: Competitor = {
  slug: 'tempo',
  name: 'Tempo',
  forWhom: 'Tempo turns feedback into pull requests. Feega edits the page in front of you.',
  verdict:
    'Pick Tempo if you want a desktop app where Claude or Codex works in git worktrees and turns requests from Slack, issues and approvals into pull requests, next to a canvas backed by your React components. Pick Feega if you want to click an element in your running app and change it yourself, with the edit written to your file. Tempo runs a software team’s pipeline. Feega is a hand editor.',
  facts: {
    what: fact('An AI software factory that turns feedback, issues and requirements into pull requests for review, with a canvas backed by your React components', 'Tempo docs', DOCS),
    where: fact('A desktop app for macOS and Windows', 'Tempo quick start', QUICK),
    price: fact(NOT_STATED, 'Tempo quick start', QUICK),
    openSource: fact(NOT_STATED, 'Tempo docs', DOCS),
    frameworks: fact('The canvas is described for React; no framework list found', 'Tempo quick start', QUICK),
    writes: fact('Works in isolated git worktrees and produces pull requests for review', 'Tempo quick start', QUICK),
    ai: fact('Runs Claude or Codex on your own plan or API key; a free GPT-5.4-mini option needs no setup', 'Tempo quick start', QUICK),
    collab: fact('Triggers include Slack messages, issue changes, GitHub events and human approvals', 'Tempo docs', DOCS)
  },
  pickThem: ['You want requests turned into pull requests automatically.', 'Your team works from Slack and issue trackers.', 'Your front end is React.'],
  pickFeega: ['You want to edit a page by hand, now.', 'Your front end is Svelte, Vue, Nuxt or Astro.', 'You want an open-source editor with no model required.'],
  beats: [
    {
      heading: 'A pipeline or a pointer',
      paragraphs: [
        'Tempo’s docs describe work that starts from Slack messages, issue changes, GitHub events or schedules, and ends in a pull request a person reviews.',
        'Feega starts from the page. You click what is wrong and fix it, then read the diff.'
      ]
    },
    {
      heading: 'Where the agent runs',
      paragraphs: [
        'Tempo runs Claude or Codex inside its desktop app, on your Claude or ChatGPT plan or an API key.',
        'Feega runs no agent. If you want one, your own coding agent connects over MCP and sees the element you selected.'
      ]
    },
    {
      heading: 'Frameworks',
      paragraphs: [
        'Tempo’s canvas is described as backed by your React components, and we found no longer framework list.',
        'Feega edits SvelteKit, React with Vite, Next.js, Vue, Nuxt, React Router 7, Astro and Vite projects.'
      ]
    }
  ],
  theirFlow: { title: 'Tempo', steps: ['Receive a request', 'The agent works in a worktree', 'Open a pull request', 'A person reviews'] },
  cost: [
    'We could not read a price for Tempo, so we state none. Check its pricing page directly. Its docs say Claude or Codex run on your own plan or key.',
    'Feega’s editor is free. Feega Cloud is from €20 a month for the whole team, with live links, real-time collaboration and unlimited editors.'
  ],
  mistakes: [
    { q: 'Quoting old Tempo pricing.', a: 'Tempo has changed what it is. Third-party prices we saw may describe the older product, so we left them out.' },
    { q: 'Comparing a pipeline with an editor.', a: 'They can sit side by side: one creates the work, the other fixes the detail.' }
  ],
  questions: [
    { q: 'Is Tempo open source?', a: 'The pages we read do not say. Feega is Apache-2.0.' },
    { q: 'Can Tempo import my repo?', a: 'Its docs describe worktrees and pull requests. We did not find import steps, so ask Tempo.' }
  ],
  closing: 'Tempo for requests that become pull requests. Feega for the fix you can see.'
};
