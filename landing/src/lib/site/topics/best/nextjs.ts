import { figure, type Topic } from '../topic';
import { BEST_CHECKED, BEST_IMG, CONTENTFUL_DOCS, CONTENTFUL_PRICING, DOCS_CMS, DOCS_COLLECTIONS, DOCS_STUDIO, FEEGA_PRICING, KEYSTATIC_REPO, KEYSTATIC_SITE, PAYLOAD_DOCS, PAYLOAD_REPO, SANITY_DOCS, SANITY_PRICING, TINA_DOCS, TINA_PRICING, TINA_VISUAL, criteria, entry, glance } from './shared';

export const BEST_NEXTJS: Topic = {
  title: 'Best CMS for Next.js in 2026: Feega and 5 options | Feega',
  description: 'Six ways to manage content in a Next.js app: Payload, Sanity, Feega, TinaCMS, Keystatic and Contentful. Type, price, limits and best use, dated.',
  heading: 'The best CMS for Next.js in 2026, compared',
  hook: 'Six options for a Next.js app, from a CMS that lives inside it to one that lives on someone else’s servers.',
  short:
    'A Next.js project is usually an application, so the first question is whether you need a backend for your content or only a way to edit what is already in the code. Payload and Sanity answer the first, while TinaCMS, Keystatic and Feega answer the second, and Contentful sits at the enterprise end.',
  cover: figure(`${BEST_IMG}/nextjs-cover.webp`, 'A dark card reading Feega, best CMS for Next.js, with the line App Router pages, MDX posts, a backend if you need one', { width: 1200, height: 675 }),
  ranking: ['Payload', 'Sanity', 'Feega', 'TinaCMS', 'Keystatic', 'Contentful'],
  sections: [
    {
      heading: 'How we ranked them',
      html: criteria(
        [
          'How much of a backend the tool gives you: data, auth, an API for other clients.',
          'Whether it lives inside your Next.js project or beside it.',
          'The cost of the first editor and of the tenth.',
          'The honest limit: what you cannot do with it.'
        ],
        'Next.js sites tend to grow a database and a login, so the list puts tools with a real backend first and file editors after them. We make Feega, and it sits third for that reason: it edits content that is in your code and does not replace a backend. If your site has no backend and never will, move it up in your own ranking.'
      )
    },
    {
      heading: 'At a glance',
      html: glance(
        ['', 'Type', 'Starts at', 'Next.js support', 'Drawback'],
        [
          ['Payload', 'Self-hosted, inside your Next.js app', 'Open source, MIT', 'Installs in your existing app folder', 'You run the database and the hosting'],
          ['Sanity', 'Hosted content API', 'Free, then $15 per seat a month', 'Next.js is listed in its docs', 'Content leaves the repo'],
          ['Feega', 'Edits your pages and MDX files', 'Editor free, Feega Cloud from €20 a month', 'App and Pages Router, not Turbopack', 'No content API'],
          ['TinaCMS', 'Git-backed files, with an optional hosted backend', 'Free for 2 users, Team $24 per project a month', 'Visual editing for React', 'Schema and data layer to set up'],
          ['Keystatic', 'Files in the repo, with an admin', 'Open source, MIT', 'Next.js guide on its site', 'Another admin surface to host'],
          ['Contentful', 'Hosted enterprise platform', 'Free for 10 users, Lite €300 a month', 'Next.js tutorial in its docs', 'Price jumps and record limits']
        ]
      )
    },
    {
      heading: 'Payload: the CMS that installs inside your app',
      html: entry(
        `<p>Payload describes itself as a full-stack framework for Next.js. You add it to a new or existing app, and from one config it generates an admin panel, database tooling, APIs and authentication. The repository calls it the first Next.js native CMS that installs in your existing <code>/app</code> folder, which matches how Next.js developers already work: one repo, one deploy.</p>
<p>The cost is ownership. You choose and run the database, and you keep the admin and the backend up to date along with your site.</p>`,
        {
          type: 'Self-hosted, open source, inside your Next.js project.',
          from: 'Free under the MIT license. You pay for the database and the hosting you choose.',
          support: 'Built for Next.js. It supports MongoDB and Postgres, and lists live preview as a feature.',
          bestFor: 'A product with users, orders and content that should live in one codebase.',
          drawback: 'You run it. A brochure site gets a backend it does not need.',
          source: [PAYLOAD_DOCS, PAYLOAD_REPO]
        }
      )
    },
    {
      heading: 'Sanity: structured content with a free tier that holds up',
      html: entry(
        `<p>Sanity stores content in a hosted dataset and gives editors a Studio that you customize in code. Next.js is the first framework named on its docs front page. It is a fit when the same content feeds the web app, an email and a mobile client, because the API does not care who asks.</p>
<p>The free plan is generous on seats, with up to 20, but it is limited to public datasets and 250K API requests a month. Private datasets are a Growth feature.</p>`,
        {
          type: 'Headless, hosted, with a customizable Studio.',
          from: 'Free at $0. Growth is $15 per seat a month, checked 12 December 2026.',
          support: 'Next.js, Astro, Nuxt and React Router are listed with guides.',
          bestFor: 'Structured content shared across several outputs, with a team of editors.',
          drawback: 'Your words move out of the repository, and the pages need data fetching.',
          source: [SANITY_PRICING, SANITY_DOCS]
        }
      )
    },
    {
      heading: 'Feega: edit the pages and MDX you already ship',
      figure: figure(`${BEST_IMG}/cms-form.webp`, 'Feega in CMS mode: pages and data views listed on the left, the Home page as a form of text fields in the middle, and a live preview on the right', { width: 1200, height: 750 }),
      html: entry(
        `<p>Feega edits the running app, App Router or Pages Router, and its CMS mode reads text from <code>.tsx</code> and <code>.jsx</code> markup and from Markdown folders. Collections are found through <code>contentlayer.config.ts</code>, <code>velite.config.ts</code> or a plain folder such as <code>posts/</code> with front matter. Fields come from the schema when there is one. A change is a line in a file, so your pull request is the audit trail.</p>
<p>Clients use Studio. Handoff adds the script to your app layout and the header to <code>vercel.json</code>, <code>netlify.toml</code> or <code>next.config</code>.</p>`,
        {
          type: 'Visual editor and file-based CMS. No backend.',
          from: 'The editor is free under Apache-2.0. Studio needs Feega Cloud, from €20 a month for the whole team, with unlimited seats and editors and viewers included.',
          support: 'App Router and Pages Router, in .js, .jsx, .mjs and .tsx files. Turbopack is not tagged, so use the default webpack dev server.',
          bestFor: 'Marketing pages, a blog in MDX and copy that a client should change, in an app that already has its own backend.',
          drawback: 'Text that comes from props or constants is refused. It serves no content API and has no database.',
          source: [DOCS_CMS, DOCS_COLLECTIONS, DOCS_STUDIO, FEEGA_PRICING]
        }
      )
    },
    {
      heading: 'TinaCMS: Git-backed content with visual editing for React',
      html: entry(
        `<p>TinaCMS saves content as Markdown, MDX and JSON in Git and commits each change. You define collections in <code>tina/config.ts</code>, and the editor shows forms built from them. Its visual editing page says the site and the editor sit side by side, and that React is the supported framework, with Vue in progress. For a Next.js team that fits.</p>
<p>The price is per project. The free plan covers two users, and Team is $24 a project a month with the editorial workflow.</p>`,
        {
          type: 'Git-backed, with an optional hosted backend and a GraphQL API.',
          from: 'Free for 2 users. Team is $24 per project a month, checked 12 December 2026.',
          support: 'Visual editing is documented for React.',
          bestFor: 'A React team that wants a schema, Git storage and live visual editing of content.',
          drawback: 'You write the schema and wire pages to the data layer before editors can start.',
          source: [TINA_DOCS, TINA_PRICING, TINA_VISUAL]
        }
      )
    },
    {
      heading: 'Keystatic: files in the repo and an admin to edit them',
      html: entry(
        `<p>Keystatic keeps Markdown, YAML and JSON in your project and gives editors an admin interface. Next.js is one of three frameworks with a guide on its homepage. There is no database. The admin reads and writes files, in a local mode or against GitHub.</p>`,
        {
          type: 'Git-based, files in the repository, with an admin UI.',
          from: 'Open source under MIT. We did not find Cloud pricing on the page we read.',
          support: 'Next.js has an integration guide.',
          bestFor: 'A Next.js blog or docs site that should stay file-based and still have an editor-friendly admin.',
          drawback: 'You define the content schema in code, and you host the admin routes inside your app.',
          source: [KEYSTATIC_SITE, KEYSTATIC_REPO]
        }
      )
    },
    {
      heading: 'Contentful: the enterprise end of headless',
      html: entry(
        `<p>Contentful is a hosted platform with a Content Management API, a Content Delivery API, a Preview API and a GraphQL API. Its developer docs include a Next.js tutorial using the JavaScript SDK. It is built for multi-channel delivery, which is overkill for one marketing site and sensible for a large organisation.</p>
<p>The free plan is real, with 10 users, 2 locales and 10,000 records. The next step is the Lite plan at €300 a month, plus a space add-on that the page lists at $850 a month.</p>`,
        {
          type: 'Headless, hosted, API-first.',
          from: 'Free at €0. Lite is €300 a month, checked 12 December 2026.',
          support: 'A Next.js tutorial with the JavaScript SDK is in the docs.',
          bestFor: 'Large teams delivering the same content to many channels.',
          drawback: 'Record and locale limits, and a steep jump from free to paid.',
          source: [CONTENTFUL_PRICING, CONTENTFUL_DOCS]
        }
      )
    },
    {
      heading: 'Which one for which Next.js project',
      html: `<p>If the app has its own users and data, Payload puts content in the same codebase and deploy. If many teams and channels depend on one body of content, Sanity or Contentful fit, with Sanity the cheaper place to start. If you want Git history and visual editing and are comfortable with React, TinaCMS. If you want files and a simple admin, Keystatic.</p>
<p>Feega is for the case where the content is already in your components and MDX, and the job is letting people change it without opening the editor. It can sit beside a backend from this list: Feega edits the page copy, and the backend serves the records.</p>`
    }
  ],
  checked: BEST_CHECKED,
  howChecked: `<p>We make Feega, so the ranking rule is stated above and Feega is third by it. On 12 December 2026 we read the pricing and documentation pages of Payload, Sanity, TinaCMS, Keystatic and Contentful, and the Feega docs for Next.js, CMS mode and Studio. Prices are quoted as shown that day. The Payload docs page did not name a license, so we took MIT from its repository. We did not install any of them, and we did not run Feega against Turbopack, which its docs say is not tagged.</p>`,
  tryIt: [
    'Run npx feega in your Next.js folder, or open it in VS Code with Feega installed. Use the default dev server, without Turbopack.',
    'Switch to CMS and open a page. Change a heading and press Enter.',
    'If you use MDX posts, open the collection in the sidebar and edit a front matter field.',
    'Compare the result with the schema and setup the alternative you are considering would ask for.'
  ],
  mistakes: [
    { q: 'Adding a hosted CMS to a site with eight pages.', a: 'Edit the files in place first. A hosted store pays off when several channels read the content.' },
    { q: 'Running next dev with Turbopack and wondering why Feega selects nothing.', a: 'Feega does not tag elements under Turbopack. Use the default dev server.' },
    { q: 'Expecting to edit text built with a prop.', a: 'Feega refuses it. Edit the data where it is defined.' },
    { q: 'Counting only the free plan.', a: 'Check the step after free. Contentful and Storyblok jump sharply.' }
  ],
  questions: [
    { q: 'What is the best CMS for Next.js?', a: 'It depends on whether you need a backend. Payload is the most Next.js native, Sanity is the common hosted choice, and file-based tools fit sites without a backend.' },
    { q: 'Is Payload free?', a: 'The software is open source, under the MIT license per its repository. You pay for the database and hosting.' },
    { q: 'Does Feega replace a headless CMS?', a: 'No. It has no API or store. It edits the pages and Markdown in your repo, and it can sit beside a headless CMS.' },
    { q: 'Do these work with the App Router?', a: 'Feega does. For the others, check each guide, since we did not test them.' }
  ],
  sources: [PAYLOAD_DOCS, PAYLOAD_REPO, SANITY_PRICING, SANITY_DOCS, TINA_PRICING, TINA_VISUAL, KEYSTATIC_SITE, CONTENTFUL_PRICING, CONTENTFUL_DOCS, DOCS_CMS],
  readNext: ['/best/cms-for-astro', '/best/cms-for-nuxt', '/features/git-based-cms', '/alternatives/tinacms', '/for/nextjs', '/download']
};
