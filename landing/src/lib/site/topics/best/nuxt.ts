import { figure, type Topic } from '../topic';
import { EditorShotId } from '../../editor-shots';
import { BEST_CHECKED, BEST_IMG, DECAP_INSTALL, DOCS_CMS, DOCS_COLLECTIONS, DOCS_STUDIO, FEEGA_PRICING, NUXT_CONTENT, NUXT_STUDIO, SANITY_DOCS, SANITY_PRICING, STORYBLOK_GUIDES, STORYBLOK_PRICING, STRAPI_DOCS, STRAPI_PRICING, criteria, entry, glance } from './shared';

export const BEST_NUXT: Topic = {
  title: 'Best CMS for Nuxt in 2026: Nuxt Studio and Feega | Feega',
  description: 'Six ways to manage content in a Nuxt site: Nuxt Studio, Feega, Storyblok, Sanity, Decap CMS and Strapi. Type, price, limits and best use, with dates.',
  heading: 'The best CMS for Nuxt in 2026, compared',
  hook: 'Nuxt has a content module and a first-party editor for it, so the question is when to go beyond them.',
  short:
    'Nuxt is the one framework here with its own file-based content module, Nuxt Content, and its own visual editor for it, Nuxt Studio. That makes Nuxt Studio the first answer for a Nuxt Content site, and the rest of the list is about editing pages, serving other apps or giving clients a different front door.',
  cover: figure(`${BEST_IMG}/nuxt-cover.webp`, 'A dark card reading Feega, best CMS for Nuxt, with the line .vue pages and a content folder', { width: 1200, height: 675 }),
  ranking: ['Nuxt Studio', 'Feega', 'Storyblok', 'Sanity', 'Decap CMS', 'Strapi'],
  sections: [
    {
      heading: 'How we ranked them',
      html: criteria(
        [
          'Whether the tool is built for Nuxt or merely usable with it.',
          'Whether it edits Nuxt Content files, the .vue pages, or an outside store.',
          'What an editor sees: a Notion-like editor, a form, a block builder.',
          'The cost of the first paid step.'
        ],
        'Nuxt Studio is first because it is made for Nuxt Content and is free to self-host. Feega is second: it also reads Nuxt Content folders and edits the .vue pages that Nuxt Studio does not. We make Feega, so weigh that. If your site is a Nuxt Content site with Markdown and nothing else, Nuxt Studio may be all you need.'
      )
    },
    {
      heading: 'At a glance',
      html: glance(
        ['', 'Type', 'Starts at', 'Nuxt support', 'Drawback'],
        [
          ['Nuxt Studio', 'Git-based visual editor for Nuxt Content', 'Free, MIT, self-hosted', 'Built for Nuxt Content', 'Only for Nuxt Content projects'],
          ['Feega', 'Edits .vue pages and Nuxt Content files', 'Editor free, Feega Cloud from €20 a month', 'Nuxt 3.21 and Nuxt 4', 'No content API, client script added by hand'],
          ['Storyblok', 'Hosted headless CMS with a visual editor', 'Free Starter, Growth $99 a month', 'Nuxt guides on its site', 'Content lives in Storyblok'],
          ['Sanity', 'Hosted content API', 'Free, then $15 per seat a month', 'Nuxt is listed in its docs', 'Content leaves the repo'],
          ['Decap CMS', 'Files in Git through an admin page', 'Free software, MIT', 'A Nuxt guide exists', 'You write config.yml'],
          ['Strapi', 'Open-source headless CMS', 'Community free, Growth $45 a month', 'No framework named on its intro page', 'A service to host']
        ]
      )
    },
    {
      heading: 'Nuxt Studio: the editor made for Nuxt Content',
      html: entry(
        `<p>Nuxt Content is described on its site as a Git-based CMS for Nuxt developers: you write Markdown, YAML and JSON in collections declared in <code>content.config.ts</code>, and query them with a typed builder. Nuxt Studio is the visual editor on top. Its site says it is self-hosted, edits content in a Notion-like editor with a code editor for Markdown, MDC, YAML and JSON, and commits to GitHub or GitLab so your pipeline rebuilds the site. Drafts stay local until published.</p>`,
        {
          type: 'Git-based visual editor for Nuxt Content, self-hosted.',
          from: 'Its site says free forever under the MIT license when self-hosted. Paid plans are not listed.',
          support: 'Built for Nuxt Content. Sign-in through GitHub, GitLab or Google, or your own auth.',
          bestFor: 'A Nuxt site whose content is Markdown and data in the content folder.',
          drawback: 'It edits Nuxt Content, and the text in your .vue templates is outside its reach.',
          source: [NUXT_STUDIO, NUXT_CONTENT]
        }
      )
    },
    {
      heading: 'Feega: the .vue pages and the content folder in one tool',
      html: entry(
        `<p>Feega starts your Nuxt dev server, shows the running page and writes edits to the <code>.vue</code> file behind the element you click. In CMS mode it also lists the folders of <code>content/</code> in a project that uses <code>@nuxt/content</code>, with fields read from the schema in <code>content.config.ts</code> or from the front matter. Folders that differ by a language segment appear as one collection with a switch.</p>
<p>For clients, Studio applies the same drafts and publish flow. The automatic Handoff setup lists Next.js, Astro, SvelteKit and plain HTML, so on Nuxt you add the Studio script to your layout yourself and send the frame header from your server or host.</p>`,
        {
          type: 'Visual editor and file-based CMS. No content store.',
          from: 'The editor is free under Apache-2.0. Studio needs Feega Cloud, from €20 a month for the whole team, with unlimited seats and editors and viewers included.',
          support: 'Nuxt 3.21 and Nuxt 4 are tested on macOS, Linux and Windows. Feega must start the dev server itself.',
          bestFor: 'A Nuxt site where layout, page copy and content all need hands, and where a client edits copy on the live page.',
          drawback: 'No API for other apps, and text from props or data is read only.',
          source: [DOCS_CMS, DOCS_COLLECTIONS, DOCS_STUDIO, FEEGA_PRICING]
        }
      )
    },
    {
      heading: 'Storyblok: blocks and a visual editor, hosted',
      html: entry(
        `<p>Storyblok has Nuxt guides on its site covering visual preview, routing, content modeling and internationalization, which is more Nuxt detail than most hosted tools show. Editors compose pages from blocks in a visual editor that is part of every plan.</p>`,
        {
          type: 'Headless, hosted, with a visual editor.',
          from: 'Starter is free with one seat. Growth is $99 a month, checked 12 December 2026.',
          support: 'Guides for preview, routing, content modeling and internationalization.',
          bestFor: 'A marketing site built from reusable blocks by non-developers.',
          drawback: 'Your content and page structure live in Storyblok, and plan limits apply to seats and traffic.',
          source: [STORYBLOK_PRICING, STORYBLOK_GUIDES]
        }
      )
    },
    {
      heading: 'Sanity: structured content, shared widely',
      html: entry(
        `<p>Sanity lists Nuxt among the frameworks with guides on its docs front page. The pattern is the usual headless one: define a schema, edit in the Studio, and fetch from your Nuxt pages. It earns its place when the same content feeds more than the website.</p>`,
        {
          type: 'Headless, hosted, with a customizable Studio.',
          from: 'Free at $0 with up to 20 seats and public datasets. Growth is $15 per seat a month.',
          support: 'Nuxt is listed in the framework guides.',
          bestFor: 'Content shared between a Nuxt site, an app and other channels.',
          drawback: 'A schema to write, pages to rewire, and the content no longer sits in your repo.',
          source: [SANITY_PRICING, SANITY_DOCS]
        }
      )
    },
    {
      heading: 'Decap CMS: a free admin with a Nuxt guide',
      html: entry(
        `<p>Decap lists a Nuxt platform guide on its install page. It adds a separate admin that edits files through your Git host. On a Nuxt Content site that overlaps with Nuxt Studio, and it makes sense mostly when you want no dependency on the Nuxt team's tools.</p>`,
        {
          type: 'Git-based, files in the repository, through an admin page.',
          from: 'Free software under the MIT license.',
          support: 'A Nuxt guide is listed on the install page.',
          bestFor: 'A team that wants a vendor-free admin and already writes Markdown.',
          drawback: 'A config file to maintain and a Git login for each editor.',
          source: [DECAP_INSTALL]
        }
      )
    },
    {
      heading: 'Strapi: an API you run yourself',
      html: entry(
        `<p>Strapi is an open-source headless CMS with REST and GraphQL content APIs and a permissions model. The intro page names no frameworks, so a Nuxt app uses it the way it uses any HTTP API, and that is our reading. Choose it when you need roles, relations and an admin for non-technical staff, and can run a Node service.</p>`,
        {
          type: 'Headless, open source, self-hosted or Strapi Cloud.',
          from: 'Community is free under MIT. Growth is $45 a month with three users, checked 12 December 2026.',
          support: 'No framework named on the page we read.',
          bestFor: 'An app-like Nuxt site with structured data and permissions.',
          drawback: 'A second service to deploy and keep updated.',
          source: [STRAPI_PRICING, STRAPI_DOCS]
        }
      )
    },
    {
      heading: 'Which one for which Nuxt project',
      html: `<p>A Nuxt Content site starts with Nuxt Studio, and adds Feega only if you also want to edit the page templates and let a client change copy on the live pages. A site that is mostly pages and a few collections is the case for Feega alone. Pick Storyblok for a block-based marketing team, Sanity for shared structured content, and Strapi for an app with permissions.</p>`
    },
    {
      heading: 'The editor in a Nuxt project',
      html: `<p>The editor opens the project and shows the running page, its layers and its properties.</p>`,
      editor: EditorShotId.Nuxt
    }
  ],
  checked: BEST_CHECKED,
  howChecked: `<p>We make Feega, which is why Nuxt Studio is ranked ahead of it and the reason is written above. On 12 December 2026 we read the Nuxt Studio and Nuxt Content sites, the pricing and docs of Storyblok, Sanity, Decap and Strapi, and the Feega docs for Nuxt, CMS mode and Studio. Nuxt Studio's page lists no paid plans, so we do not know if any exist. The Nuxt Content license was not stated on the pages we read. We did not run any alternative.</p>`,
  tryIt: [
    'Open your Nuxt project in VS Code with Feega installed, or run npx feega in its folder, and let Feega start the dev server.',
    'Switch to CMS and look for your content folders in the sidebar.',
    'Open a page, edit a heading and press Enter, then check Changes.',
    'If you use Nuxt Studio, compare what each one lets you edit.'
  ],
  mistakes: [
    { q: 'Adding a hosted CMS before trying Nuxt Content.', a: 'Nuxt Content and Nuxt Studio cover Markdown sites with no extra service.' },
    { q: 'Attaching Feega to a Nuxt server that is already running.', a: 'Feega must start the dev server for elements to map to source.' },
    { q: 'Assuming Handoff sets up Nuxt for you.', a: 'Its automatic setup lists Next.js, Astro, SvelteKit and plain HTML. On Nuxt add the script by hand.' },
    { q: 'Expecting Nuxt Studio to edit template text.', a: 'It is an editor for Nuxt Content files. Text in .vue templates needs another tool.' }
  ],
  questions: [
    { q: 'What is the best CMS for Nuxt?', a: 'For a Nuxt Content site, Nuxt Studio. For page templates and client edits on the live site, Feega. For hosted content shared widely, Sanity or Storyblok.' },
    { q: 'Is Nuxt Studio free?', a: 'Its site says free forever under MIT when self-hosted, and lists no paid plans.' },
    { q: 'Does Feega work with Nuxt Content?', a: 'Yes. It lists the folders of content/ in a project with @nuxt/content and reads the schema from content.config.ts.' },
    { q: 'Which Nuxt versions does Feega test?', a: 'Nuxt 3.21 and Nuxt 4, on macOS, Linux and Windows.' }
  ],
  sources: [NUXT_STUDIO, NUXT_CONTENT, STORYBLOK_PRICING, STORYBLOK_GUIDES, SANITY_PRICING, SANITY_DOCS, DECAP_INSTALL, STRAPI_PRICING, STRAPI_DOCS, DOCS_CMS],
  readNext: ['/best/cms-for-astro', '/best/cms-for-sveltekit', '/features/git-based-cms', '/for/vue', '/alternatives/decap-cms', '/download']
};
