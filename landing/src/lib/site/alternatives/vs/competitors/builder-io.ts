import type { Competitor } from '../build';
import { NOT_STATED, fact } from './fact';

const HOME = 'https://www.builder.io/';
const PRICING = 'https://www.builder.io/pricing';
const FIGMA = 'https://www.builder.io/figma-to-code';

export const BUILDER_IO: Competitor = {
  slug: 'builder-io',
  name: 'Builder.io Visual Copilot',
  forWhom: 'Builder.io turns Figma and prompts into code. Feega edits the code that runs.',
  verdict:
    'Pick Builder.io if your design lives in Figma and you want AI to turn it into code, or if a team wants a visual canvas wired to its components with changes arriving as pull requests. Pick Feega if the page is already running from your repo and you want to click it and change it by hand. Visual Copilot generates code from a design. Feega edits code that exists.',
  facts: {
    what: fact('Visual Copilot turns Figma designs into code; Builder also offers a visual canvas wired to your components and an agent whose changes arrive as pull requests', 'Builder.io Figma to code', FIGMA),
    where: fact('A Figma plugin and the Builder web app', 'Builder.io Figma to code', FIGMA),
    price: fact('Free $0 with 60 credits a month; Pro $24 and Team $40 per user a month, each with 500 monthly credits', 'Builder.io pricing', PRICING),
    openSource: fact(NOT_STATED, 'Builder.io', HOME),
    frameworks: fact('Output for React, Vue, Svelte, Angular, Qwik, Kotlin, Flutter, SwiftUI, React Native and HTML, styled with Tailwind CSS or CSS Modules', 'Builder.io Figma to code', FIGMA),
    writes: fact('Works with existing repos: the agent’s code changes appear as pull requests, and Visual Copilot output can be integrated into your codebase', 'Builder.io', HOME),
    ai: fact('Metered in agent credits; extra credits are $25 per 500 on Pro and Team', 'Builder.io pricing', PRICING),
    collab: fact('Free includes 1 user, up to 5; Team allows up to 20 users, with roles and peer review', 'Builder.io pricing', PRICING)
  },
  pickThem: ['Your source of truth is a Figma file.', 'You want AI to generate components in many frameworks.', 'A team reviews every change as a pull request.'],
  pickFeega: ['The page is already built and running.', 'You want to change values by hand, with no credits.', 'You want an open-source tool inside your editor.'],
  beats: [
    {
      heading: 'Generate from a design, or edit what runs',
      paragraphs: [
        'Visual Copilot starts from a Figma design and writes components in the framework you pick. That is the right tool when the design leads and the code does not exist yet.',
        'Feega starts from the running page. You click the element, change its values, and the edit lands in the file that renders it.'
      ]
    },
    {
      heading: 'Credits against a plain diff',
      paragraphs: [
        'Builder’s AI work draws on agent credits, with a free tier of 60 a month and 15 a day. Its pricing page lists extra credits at $25 per 500.',
        'Feega’s hand edits use no model and no credits. Its flows, personas and agent team run on your own coding agent over MCP.'
      ]
    },
    {
      heading: 'Pull requests are Builder’s strength',
      paragraphs: [
        'Builder says its agent’s changes go through pull requests and the same review process as the rest of your code, on GitHub, GitLab or Bitbucket. That suits a team with a strict review flow.',
        'Feega never commits. Each edit shows in Changes as a diff, which you keep or undo, and then your usual git tools take over.'
      ]
    }
  ],
  theirFlow: { title: 'Builder.io', steps: ['Design in Figma', 'Generate code with Visual Copilot', 'Review the pull request', 'Merge'] },
  cost: [
    'Builder.io charges per user per month and meters AI in credits. Prices are as listed on its pricing page in December 2026 and may change.',
    'Feega’s editor is free. Feega Cloud is from €20 a month for the whole team, with live links, real-time collaboration and unlimited editors.'
  ],
  mistakes: [
    { q: 'Comparing a generator with an editor.', a: 'Visual Copilot writes new code from a design. Feega changes code that already exists. They answer different questions.' },
    { q: 'Ignoring credits.', a: 'Free allows 15 credits a day, so check how many a real session uses before you plan around it.' }
  ],
  questions: [
    { q: 'Does Feega read Figma files?', a: 'No. It edits the app you are running. It can paste a design from Figma into the page.' },
    { q: 'Is Builder.io open source?', a: 'The pages we read do not say. Feega is Apache-2.0.' }
  ],
  closing: 'Builder.io when a design leads. Feega when the code does.'
};
