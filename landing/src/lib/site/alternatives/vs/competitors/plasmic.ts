import type { Competitor } from '../build';
import { fact } from './fact';

const REPO = 'https://github.com/plasmicapp/plasmic';
const PRICING = 'https://www.plasmic.app/pricing';
const LOADER = 'https://docs.plasmic.app/learn/loader-vs-codegen/';

export const PLASMIC: Competitor = {
  slug: 'plasmic',
  name: 'Plasmic',
  forWhom: 'Plasmic is a visual builder wired to your React app. Feega edits the app itself.',
  verdict:
    'Pick Plasmic if non-developers should build and publish pages from your own React components, either fetched at runtime or synced into the repo. Pick Feega if developers want to click elements in the running app and have the change written to the file that renders them. Plasmic keeps pages in a Plasmic project. Feega has no project of its own.',
  facts: {
    what: fact('An open-source visual builder; pages are designed in Plasmic and used in your app through a loader or generated code', 'Plasmic on GitHub', REPO),
    where: fact('Plasmic’s web studio, with a loader or CLI in your codebase', 'Loader or codegen', LOADER),
    price: fact('Free $0; Starter $39, Pro $103 and Scale $399 a month billed yearly', 'Plasmic pricing', PRICING),
    openSource: fact('Yes: MIT outside the platform folder, AGPL for the platform', 'Plasmic on GitHub', REPO),
    frameworks: fact('Loader packages for Next.js and React; the codegen page discusses React code only', 'Loader or codegen', LOADER),
    writes: fact('Codegen: the plasmic sync CLI pulls generated React code into your repo. Loader: no Plasmic-generated code is checked into your repo', 'Loader or codegen', LOADER),
    ai: fact('Plasmic AI is in beta; Pro lists unlimited access. No credit system on the pricing page', 'Plasmic pricing', PRICING),
    collab: fact('Free allows 3 collaborators; Pro includes 4 and Scale 8, with extra collaborators sold per seat', 'Plasmic pricing', PRICING)
  },
  pickThem: ['Marketers or designers build pages from your React components.', 'You want a CMS and A/B testing around the pages.', 'You want an open-source visual builder you can fork.'],
  pickFeega: ['Developers change the real app by clicking.', 'You want no second project to keep in step.', 'You want the edit as a diff, not a sync.'],
  beats: [
    {
      heading: 'A second place for pages, or none',
      paragraphs: [
        'Plasmic’s docs describe two ways to use a page: a loader that fetches it at runtime, with no Plasmic-generated code in your repo, or codegen that syncs React code in through a CLI.',
        'Feega has no project to sync. The page is already your code, and the editor changes it in place.'
      ]
    },
    {
      heading: 'Frameworks',
      paragraphs: [
        'Plasmic’s loader has packages for Next.js and React, and its docs say the approach is portable to more frameworks. Its codegen page covers React.',
        'Feega works on SvelteKit, React with Vite, Next.js, Vue, Nuxt, React Router 7, Astro and plain Vite, and does not support Angular or Create React App.'
      ]
    },
    {
      heading: 'Open source on both sides',
      paragraphs: [
        'Both are open source, but under different terms: Plasmic is MIT outside its platform folder and AGPL for the platform, and Feega is Apache-2.0.',
        'The difference is the model. Plasmic is a studio you build in. Feega is an editor for what you already built.'
      ]
    }
  ],
  theirFlow: { title: 'Plasmic', steps: ['Design in the studio', 'Publish the page', 'Fetch with the loader or run plasmic sync', 'Deploy'] },
  cost: [
    'Plasmic prices by plan and collaborator count, with paid plans billed yearly. Figures here are as of December 2026, from its pricing page.',
    'Feega’s editor is free. Feega Cloud is from €20 a month for the whole team, with live links, real-time collaboration and unlimited editors.'
  ],
  mistakes: [
    { q: 'Assuming loader mode puts code in your repo.', a: 'Its docs say no Plasmic-generated code is checked in with the loader.' },
    { q: 'Choosing on licence.', a: 'Both are open source. Choose on who edits and where the page lives.' }
  ],
  questions: [
    { q: 'Can I use Plasmic and Feega together?', a: 'With codegen the generated files sit in your repo, so Feega can edit them. Edits made by hand may be overwritten by the next sync, so commit before you sync.' },
    { q: 'Does Plasmic support Vue or Svelte?', a: 'The pages we read describe React and Next.js packages. A forum post claims more, which we did not verify.' }
  ],
  closing: 'Plasmic for pages built in a studio. Feega for pages already in your code.'
};
