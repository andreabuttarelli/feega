import type { Competitor } from '../build';
import { NOT_STATED, fact } from './fact';

const PRICING = 'https://webflow.com/pricing';
const DEVELOPERS = 'https://webflow.com/solutions/developers';

export const WEBFLOW: Competitor = {
  slug: 'webflow',
  name: 'Webflow',
  forWhom: 'Webflow hosts a visual site. Feega edits the code you already have.',
  verdict:
    'Pick Webflow if designers and marketers build and publish the site on a visual canvas, with hosting and a CMS in one place. Pick Feega if the site or app already lives in your repo and you want to change it by clicking, with every edit written to your files as a diff. Webflow can export code on paid workspace plans, but the Webflow project stays the source of truth. In Feega your repo is.',
  facts: {
    what: fact('A visual site builder with an AI Assistant, App Gen for prompt-built apps, a CMS and hosting', 'Webflow for developers', DEVELOPERS),
    where: fact('In the browser, on Webflow’s canvas; apps deploy to Webflow Cloud', 'Webflow for developers', DEVELOPERS),
    price: fact('Site plans: Starter free, Basic $15, Premium $25 a month billed yearly. Workspace plans from free to $49 a month, with code export on paid ones', 'Webflow pricing', PRICING),
    openSource: fact(NOT_STATED, 'Webflow pricing', PRICING),
    frameworks: fact('Webflow Cloud lists Next.js and Astro, among others. Sites are built on the canvas, so they do not use your framework', 'Webflow for developers', DEVELOPERS),
    writes: fact('Exports semantic HTML, CSS and JS, and connects to a GitHub repo for Webflow Cloud deploys. It does not open your existing repo and edit it in place', 'Webflow for developers', DEVELOPERS),
    ai: fact('AI Assistant on all site plans; workspace plans include 200 to 400 AI credits a month, and 2,000 more cost $20 a month', 'Webflow pricing', PRICING),
    collab: fact('Seats are sold per person: a full seat is $39 a month and a limited seat $15', 'Webflow pricing', PRICING)
  },
  pickThem: ['Designers publish the site without a developer.', 'You want hosting, a CMS and forms in one product.', 'The site shares no code with your app.'],
  pickFeega: ['The site or app already lives in your repo.', 'You want edits as a diff in your own files.', 'You want an open-source tool you can run offline.'],
  beats: [
    {
      heading: 'Where the code lives',
      paragraphs: [
        'In Webflow the project is built on its canvas and hosted by Webflow. Its pricing page says code export is available on any paid workspace plan, that CMS content is exported collection by collection, and that forms stop working after export.',
        'Feega starts from the other end. Your repo is the source, and the editor writes Tailwind classes or CSS rules into the file behind the element you clicked.'
      ]
    },
    {
      heading: 'Hosting and CMS are Webflow’s strength',
      paragraphs: [
        'Webflow gives you hosting, a CMS and forms out of the box, and its plans scale from a free starter to enterprise. A repo gives you none of that by default.',
        'Feega has a CMS mode for editing the words, images and data of your own project, and your hosting stays wherever it is today. It does not host anything.'
      ]
    },
    {
      heading: 'Who edits what',
      paragraphs: [
        'Webflow is built so non-developers can ship a site. Feega is built so a developer, or a designer working in the developer’s repo, can fix spacing and type in the real app without rebuilding it elsewhere.',
        'In Feega editors and viewers are included, so a client can change copy in CMS mode at no extra cost.'
      ]
    }
  ],
  theirFlow: { title: 'Webflow', steps: ['Build on the canvas', 'Publish to Webflow hosting', 'Export code on a paid plan', 'Rebuild forms and CMS yourself'] },
  cost: [
    'Webflow charges per site plan and per workspace plan, with seats and AI credits as add-ons. Prices change, so read its pricing page again before you buy. The figures here are as of December 2026.',
    'Feega’s editor is free and open source. Feega Cloud is from €20 a month for the whole team, with live links, real-time collaboration and unlimited editors.'
  ],
  mistakes: [
    { q: 'Treating export as migration.', a: 'Webflow says forms stop working after export and CMS content exports per collection. Plan the move before you rely on it.' },
    { q: 'Moving a site designers publish weekly.', a: 'If they work in Webflow every week, a repo takes that away from them.' }
  ],
  questions: [
    { q: 'Can Webflow edit the code in my repo?', a: 'Its pages describe exporting code and deploying apps to Webflow Cloud through GitHub. We found no description of opening your existing repo and editing it in place.' },
    { q: 'Is Webflow open source?', a: 'The pages we read do not say so. Feega is open source under Apache-2.0.' }
  ],
  closing: 'Webflow for a site people publish from a canvas. Feega for the code you already ship.'
};
