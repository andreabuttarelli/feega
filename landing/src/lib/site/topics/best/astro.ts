import { figure, type Topic } from '../topic';
import { BEST_CHECKED, BEST_IMG, DECAP_INSTALL, DECAP_INTRO, DOCS_CMS, DOCS_COLLECTIONS, DOCS_STUDIO, FEEGA_PRICING, KEYSTATIC_REPO, KEYSTATIC_SITE, SANITY_DOCS, SANITY_PRICING, STORYBLOK_GUIDES, STORYBLOK_PRICING, criteria, entry, glance } from './shared';

export const BEST_ASTRO: Topic = {
  title: 'Best CMS for Astro in 2026: Feega and 4 options | Feega',
  description: 'Five ways to edit content in an Astro site: Feega, Keystatic, Decap CMS, Sanity and Storyblok. Type, price, limits and best use for each, with dates.',
  heading: 'The best CMS for Astro in 2026, compared',
  hook: 'Five options for an Astro site, ranked by one stated rule, with the price and the drawback of each.',
  short:
    'For an Astro site whose content already lives in the repository, Keystatic, Decap and Feega keep it there, while Sanity and Storyblok move it into a hosted API. We rank by how little they ask you to change in a working site, and we make Feega, so check that rule against your own project.',
  cover: figure(`${BEST_IMG}/astro-cover.webp`, 'A dark card reading Feega, best CMS for Astro, with the line pages in .astro files, posts in content collections', { width: 1200, height: 675 }),
  ranking: ['Feega', 'Keystatic', 'Decap CMS', 'Sanity', 'Storyblok'],
  sections: [
    {
      heading: 'How we ranked them',
      html: criteria(
        [
          'Where the content lives: in your repository, or in a vendor store behind an API.',
          'What you must write before an editor can start: a schema, a config file, nothing.',
          'What the first useful hour costs: a login, a deploy, a plan.',
          'The honest price of one more editor.',
          'How well the tool knows Astro, based on a guide or a mention on its own site.'
        ],
        'The order below follows the first two points: content stays in the repo, and the least setup comes first. That rule favours tools that edit files, and it is not the right rule for a site that serves content to a mobile app. We make Feega, which is why it is first under this rule. Where another tool is the better answer, the entry says so.'
      )
    },
    {
      heading: 'At a glance',
      html: glance(
        ['', 'Type', 'Starts at', 'Astro support', 'Drawback'],
        [
          ['Feega', 'Edits your files, Markdown and Astro pages', 'Editor free, Studio €15 per editor a month', 'Astro 5 and 7 verified, Astro 6 untested', 'No content API, dev server must be started by Feega'],
          ['Keystatic', 'Files in the repo, no database', 'Open source, MIT', 'Astro guide on its site', 'Cloud pricing not checked'],
          ['Decap CMS', 'Files in Git through an admin page', 'Free software, MIT', 'Works from the public folder, no Astro guide listed', 'You write config.yml by hand'],
          ['Sanity', 'Hosted content API', 'Free, then $15 per seat a month', 'Astro listed in its docs', 'Content leaves the repo'],
          ['Storyblok', 'Hosted headless CMS with a visual editor', 'Free Starter, then $99 a month', 'Astro guides on its site', 'Per-plan seat and traffic limits']
        ]
      )
    },
    {
      heading: 'Feega: edit the .astro file and the collection you already have',
      figure: figure(`${BEST_IMG}/cms-changes.webp`, 'Feega CMS mode on a testimonials collection shown as cards, with the Changes panel listing three edits and an Undo button next to each', { width: 1200, height: 750 }),
      html: entry(
        `<p>Feega is a visual editor for your running app, and its CMS mode is the part about words and data. The page you click is an <code>.astro</code> file, and the form edits the text in it. Posts in a content collection show up in the sidebar, with fields read from the zod schema in <code>src/content.config.ts</code>, so a <code>draft</code> flag becomes a switch and a date becomes a date picker. Nothing is stored outside the repo, and a change is a line in a diff.</p>
<p>Clients use the same screen in Studio, with drafts shared by the team and one commit on Publish. The Handoff button adds the script to your Astro layout and the frame header to <code>vercel.json</code>, <code>netlify.toml</code> or <code>public/_headers</code>.</p>`,
        {
          type: 'Visual editor and file-based CMS. No content store.',
          from: 'The editor is free and open source under Apache-2.0. Studio and shared drafts need Feega Teams, from €15 per editor a month after a 7-day free trial, with content editors and viewers free.',
          support: 'Astro 5 and 7 are verified for select, text and structure edits, and Astro 6 is untested. Collections are found through glob loaders and the legacy content folder.',
          bestFor: 'A site where the developer and the client both need to edit what is already in the repo.',
          drawback: 'It does not serve content to other apps. Text built from a prop is read only, and Feega has to start the dev server itself.',
          source: [DOCS_CMS, DOCS_COLLECTIONS, DOCS_STUDIO, FEEGA_PRICING]
        }
      )
    },
    {
      heading: 'Keystatic: the closest in spirit, with its own admin',
      html: entry(
        `<p>Keystatic turns Markdown, YAML and JSON in your project into something an editor can use, and it ships its own admin interface. Its homepage lists integration guides for Astro, Next.js and Remix, which makes it a deliberate choice for Astro rather than a general tool that happens to work. You describe collections in a config file, and the admin reads from it.</p>
<p>The GitHub repository states the MIT license and describes content kept in files with no database. The homepage mentions a GitHub mode and a local mode, and a Keystatic Cloud that helps with GitHub sign-in and images. It gave no price for the Cloud, so we do not quote one.</p>`,
        {
          type: 'Git-based, files in the repository, with an admin UI.',
          from: 'Open source under MIT. Cloud pricing not shown on the page we read.',
          support: 'Astro has a guide on the homepage, next to Next.js and Remix.',
          bestFor: 'An Astro blog or docs site where you want a dedicated admin for editors and are happy to describe fields in code.',
          drawback: 'You write the content schema yourself, and the admin is a second surface beside your own pages.',
          source: [KEYSTATIC_SITE, KEYSTATIC_REPO]
        }
      )
    },
    {
      heading: 'Decap CMS: a free admin page and a config file you own',
      html: entry(
        `<p>Decap, formerly Netlify CMS, is an open-source React app that wraps Git operations through the GitHub, GitLab or Bitbucket APIs. For an Astro project the install page says to put the <code>admin/</code> folder in <code>/public</code>, and it lists dedicated guides for Next.js, Nuxt and SvelteKit but none for Astro.</p>
<p>You write <code>config.yml</code>, name each collection and its fields, and pick a login backend. That is more setup than Feega needs, and it gives you a separate admin that you fully own and that costs nothing to license.</p>`,
        {
          type: 'Git-based, files in the repository, through an admin page you deploy.',
          from: 'Free software under the MIT license. Hosting and any authentication service are yours to arrange.',
          support: 'Works as a static folder in public. No Astro guide is listed on the install page.',
          bestFor: 'Teams who want no vendor and are fine with a config file and Git logins for editors.',
          drawback: 'Editors need a way to sign in through your Git host or a gateway, and the config grows with the site.',
          source: [DECAP_INTRO, DECAP_INSTALL]
        }
      )
    },
    {
      heading: 'Sanity: a hosted content store with a generous free plan',
      html: entry(
        `<p>Sanity keeps content in a hosted store that your Astro pages query. Its documentation front page lists Next.js, Astro, Nuxt and React Router as frameworks with guides, and describes the Studio as a customizable multiplayer CMS. That is the right model when content is structured, shared across products or edited by many people at once.</p>
<p>It also means a migration. Your text moves out of the repo, your pages gain data fetching, and the repository no longer holds the words you publish.</p>`,
        {
          type: 'Headless, hosted content with an API.',
          from: 'Free at $0 with up to 20 seats, two public datasets and 250K API requests a month. Growth is $15 per seat a month, checked 12 December 2026.',
          support: 'Astro is listed among the framework guides in the docs.',
          bestFor: 'Structured content used in several places, with many editors.',
          drawback: 'Your content leaves the repository, and private datasets need a paid plan.',
          source: [SANITY_PRICING, SANITY_DOCS]
        }
      )
    },
    {
      heading: 'Storyblok: a visual editor on top of a hosted CMS',
      html: entry(
        `<p>Storyblok pairs a hosted headless CMS with a visual editor for marketing teams. Its guides page includes an Astro integration with sections on visual preview, routing, content modeling and internationalization. The pricing page says the visual editor is part of every plan, the free Starter included.</p>
<p>The pricing steps up quickly. Growth is $99 a month on a monthly bill, with five seats, and extra seats cost $15 each.</p>`,
        {
          type: 'Headless, hosted, with a visual editor.',
          from: 'Starter is free with one seat. Growth is $99 a month, or $90.75 billed annually, on 12 December 2026.',
          support: 'Astro has guides for preview, routing and content modeling.',
          bestFor: 'A marketing site where non-developers build pages from blocks.',
          drawback: 'Content and structure live in Storyblok, and the free plan is limited to one space and one seat.',
          source: [STORYBLOK_PRICING, STORYBLOK_GUIDES]
        }
      )
    },
    {
      heading: 'Which one for which Astro site',
      html: `<p>A portfolio or docs site with a handful of editors and content already in Markdown suits Keystatic or Decap. Pick Keystatic when you want a tool built around Astro, and Decap when a free, vendor-free admin matters most. Feega fits when the same person edits layout and words, or when clients should change text on the live page and see it in place.</p>
<p>A site that feeds an app, a newsletter and a store from one set of content suits Sanity. A marketing team that builds pages from blocks without a developer suits Storyblok. You can also combine tools: Feega edits the Astro pages and Markdown in the repo while a hosted CMS feeds the product catalogue, as long as the pages that read from the API are text that comes from code, which Feega leaves read only.</p>`
    }
  ],
  checked: BEST_CHECKED,
  howChecked: `<p>We make Feega, so we ranked the list with a rule that favours it and said so above. On 12 December 2026 we read the pricing and docs pages of Keystatic, Decap CMS, Sanity and Storyblok, and the Feega docs for Astro, CMS mode and Studio. We quote prices as the pages showed them on that date, and where a page gave no price or no framework detail, the entry says so. We did not install the alternatives or test their Astro integrations, so a statement like "has a guide" means the guide exists, not that we ran it.</p>`,
  tryIt: [
    'Open your Astro project in VS Code or run npx feega in its folder, so Feega starts the dev server.',
    'Switch the top bar to CMS and find your content collection in the sidebar.',
    'Open a post, change the title and press Enter, then open Changes to see the line that moved.',
    'Try the same edit in the alternative you are considering, and compare the diff you get.'
  ],
  mistakes: [
    { q: 'Choosing a hosted CMS for a ten-page site.', a: 'A file-based tool keeps the words next to the pages. Move to a hosted store when several products need the same content.' },
    { q: 'Attaching Feega to a dev server you already started.', a: 'On Astro, Feega must start the server itself, or elements will not map to source.' },
    { q: 'Comparing seats and requests across plans without a date.', a: 'Prices change. Read each pricing page the day you decide.' },
    { q: 'Expecting Decap to work with no config.', a: 'It needs a config.yml that names every collection and field.' }
  ],
  questions: [
    { q: 'Does Astro have a built-in CMS?', a: 'It has content collections for Markdown and data in the project. They give you a schema and typed queries, and no editing interface, which is where these tools come in.' },
    { q: 'Which Astro CMS is free?', a: 'Keystatic and Decap are open source under MIT, Feega is free in the editor, and Sanity and Storyblok have free plans with limits.' },
    { q: 'Can a client edit text without Git?', a: 'Yes, in Feega Studio, Keystatic Cloud or Decap through a gateway, each with different setup. Sanity and Storyblok use their own logins.' },
    { q: 'Can I switch later?', a: 'Moving between file-based tools is easy, because the content is files. Leaving a hosted store means exporting the content first.' }
  ],
  sources: [KEYSTATIC_SITE, KEYSTATIC_REPO, DECAP_INTRO, DECAP_INSTALL, SANITY_PRICING, SANITY_DOCS, STORYBLOK_PRICING, STORYBLOK_GUIDES, DOCS_CMS, DOCS_COLLECTIONS],
  readNext: ['/best/cms-for-nextjs', '/best/cms-for-sveltekit', '/features/git-based-cms', '/alternatives/decap-cms', '/pricing', '/download']
};
