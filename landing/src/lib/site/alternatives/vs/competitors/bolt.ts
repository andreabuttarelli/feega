import type { Competitor } from '../build';
import { fact } from './fact';

const PRICING = 'https://bolt.new/pricing';
const GIT = 'https://support.bolt.new/integrations/git';
const DIY = 'https://github.com/stackblitz-labs/bolt.diy';

export const BOLT: Competitor = {
  slug: 'bolt',
  name: 'Bolt',
  forWhom: 'Bolt builds apps from a prompt in the browser. Feega edits the app you run.',
  verdict:
    'Pick Bolt if you want to describe an app and get a working project in the browser, with GitHub sync and hosting included. Pick Feega if the project already exists and you want to click an element and change it, with no tokens spent. Bolt can import a repo and syncs two ways with GitHub. Its edits are made by prompting and metered in tokens. Feega’s are made by hand.',
  facts: {
    what: fact('An AI app builder in the browser that creates and edits projects from prompts', 'Bolt integrations: Expo', 'https://support.bolt.new/integrations/expo'),
    where: fact('In the browser; bolt.diy, its open-source fork, also runs locally, in Docker or as an Electron app', 'bolt.diy on GitHub', DIY),
    price: fact('Free $0 with 1M tokens a month; Pro $25 a month from 10M tokens; Teams $30 per seat a month', 'Bolt pricing', PRICING),
    openSource: fact('bolt.diy, a fork of bolt.new, is MIT-licensed. We could not confirm bolt.new itself is open source', 'bolt.diy on GitHub', DIY),
    frameworks: fact('Node.js full-stack projects in the browser, plus Expo for mobile. No full framework list on the pages we read', 'bolt.diy on GitHub', DIY),
    writes: fact('Imports a repo as a new project and syncs two ways with GitHub, committing on every change and polling about every 30 seconds. Branches can be switched, but merging happens in GitHub', 'Bolt Git integration', GIT),
    ai: fact('Metered in tokens each month; the free plan has a 300K daily cap. bolt.diy supports 22+ model providers', 'Bolt pricing', PRICING),
    collab: fact('Free allows up to 3 collaborators; Pro and Teams list unlimited collaborators', 'Bolt pricing', PRICING)
  },
  pickThem: ['You start from a prompt and no code.', 'You want hosting and GitHub sync in the same tool.', 'You are happy to pay in tokens.'],
  pickFeega: ['The repo already exists on your machine.', 'You want to move the thing, not describe it.', 'You want no tokens and no credits.'],
  beats: [
    {
      heading: 'Prompting a small change',
      paragraphs: [
        'In Bolt a change is a message, and every message draws on a monthly token allowance. A margin or a font weight is a small change that still costs a round trip.',
        'In Feega the same change is a field and a number in the Properties bar, and the page updates as you type.'
      ]
    },
    {
      heading: 'Your repo, imported or opened',
      paragraphs: [
        'Bolt’s Git page says you can import an existing repo that has a default branch and push permission, and that it loads as a new project. Bolt then commits changes and polls GitHub for yours.',
        'Feega opens the folder your editor already has, edits files in place and never commits. Your git history stays yours.'
      ]
    },
    {
      heading: 'Hosting and mobile are Bolt’s strength',
      paragraphs: [
        'New Bolt projects publish to Bolt hosting by default, Netlify is optional, and an Expo path covers mobile apps. Feega hosts nothing and does not build mobile apps.',
        'If you need a first version online today from an idea, Bolt is the faster start. If the app exists, Feega is the faster edit.'
      ]
    }
  ],
  theirFlow: { title: 'Bolt', steps: ['Write the request', 'Wait for the reply', 'Read the changes', 'Sync to GitHub'] },
  cost: [
    'Bolt’s plans are priced in tokens, and unused tokens roll over on paid plans. Prices are as listed on its pricing page in December 2026 and change, so check before you buy.',
    'Feega’s editor is free and has no usage limit. Feega Cloud is from €20 a month for the whole team, with live links, real-time collaboration and unlimited editors.'
  ],
  mistakes: [
    { q: 'Counting only the plan price.', a: 'Tokens run per message, so a long session on a large project can use more than a short one.' },
    { q: 'Expecting merges inside Bolt.', a: 'Its Git page says Bolt cannot merge, so pull requests happen in GitHub.' }
  ],
  questions: [
    { q: 'Is Bolt open source?', a: 'bolt.diy, a fork of bolt.new, is MIT-licensed. The pages we read do not state the same for the hosted bolt.new. Feega is Apache-2.0.' },
    { q: 'Can Bolt open my existing GitHub repo?', a: 'Yes, through import, as long as the repo has a default branch and you can push to it. It loads as a new Bolt project.' }
  ],
  closing: 'Bolt to start something new. Feega for the app already in your repo.'
};
