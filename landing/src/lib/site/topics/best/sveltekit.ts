import { figure, type Topic } from '../topic';
import { EditorShotId } from '../../editor-shots';
import { BEST_CHECKED, BEST_IMG, DECAP_INSTALL, DECAP_INTRO, DIRECTUS_DOCS, DIRECTUS_PRICING, DOCS_CMS, DOCS_COLLECTIONS, DOCS_STUDIO, FEEGA_PRICING, STORYBLOK_GUIDES, STORYBLOK_PRICING, STRAPI_DOCS, STRAPI_PRICING, criteria, entry, glance } from './shared';

export const BEST_SVELTEKIT: Topic = {
  title: 'Best CMS for SvelteKit in 2026: Feega and 4 options | Feega',
  description: 'Five ways to manage content in a SvelteKit site: Feega, Decap CMS, Storyblok, Strapi and Directus. Type, price, limits and best use, with dates.',
  heading: 'The best CMS for SvelteKit in 2026, compared',
  hook: 'Five options for a SvelteKit site, and the one big gap in what the vendors document.',
  short:
    'SvelteKit gets less first-party CMS documentation than React or Astro, so the honest list is shorter. Decap and Feega keep content in your repo, while Storyblok, Strapi and Directus serve it from an API that any SvelteKit load function can call.',
  cover: figure(`${BEST_IMG}/sveltekit-cover.webp`, 'A dark card reading Feega, best CMS for SvelteKit, with the line +page.svelte routes and markdown with front matter', { width: 1200, height: 675 }),
  ranking: ['Feega', 'Decap CMS', 'Storyblok', 'Strapi', 'Directus'],
  sections: [
    {
      heading: 'How we ranked them',
      html: criteria(
        [
          'Documented SvelteKit support, from the vendor itself.',
          'What a load function has to do to get the content.',
          'Whether the content stays in the repo.',
          'The monthly cost of the first paid step.'
        ],
        'This list is shorter than most because several well-known tools did not show SvelteKit support on the pages we read. Keystatic names Next.js, Remix and Astro. The Sanity docs front page listed Next.js, Astro, Nuxt and React Router. We left both out rather than assume. We make Feega, which is first because it needs no schema and no API for the content that sits in your routes.'
      )
    },
    {
      heading: 'At a glance',
      html: glance(
        ['', 'Type', 'Starts at', 'SvelteKit support', 'Drawback'],
        [
          ['Feega', 'Edits your routes and Markdown', 'Editor free, Feega Cloud from €20 a month', 'Selection and text edits, not reordering {#each} items', 'No content API'],
          ['Decap CMS', 'Files in Git through an admin page', 'Free software, MIT', 'A Svelte and SvelteKit guide exists', 'You write config.yml'],
          ['Storyblok', 'Hosted headless CMS with a visual editor', 'Free Starter, Growth $99 a month', 'A Svelte quickstart, SvelteKit not named', 'Plan limits on seats and traffic'],
          ['Strapi', 'Open-source headless CMS, self-hosted', 'Community edition free, Growth $45 a month', 'No framework named on its intro page', 'You host and maintain it'],
          ['Directus', 'Backend and admin over a database', 'Cloud from $99 a month, self-hosting free for small orgs', 'Frontend guides exist, none named on the page we read', 'Licensing needs reading']
        ]
      )
    },
    {
      heading: 'Feega: the words in your .svelte files and markdown folders',
      html: entry(
        `<p>Feega selects an element in the running SvelteKit page, reads the file and line behind it and writes your edit there, with scoped <code>&lt;style&gt;</code> blocks and Tailwind both supported. In CMS mode the form lists the text, images and links of each page, and edits go into the <code>.svelte</code> markup. For content, Feega finds plain folders such as <code>posts/</code> or <code>blog/</code> with front matter, and <code>+page.md</code> routes written with mdsvex, and reads their fields from the front matter.</p>
<p>The client side is Studio. Handoff puts the script in <code>src/app.html</code> and the header in <code>vercel.json</code>, <code>netlify.toml</code>, <code>static/_headers</code> or <code>src/hooks.server.ts</code>.</p>`,
        {
          type: 'Visual editor and file-based CMS. No content store.',
          from: 'The editor is free under Apache-2.0. Studio is part of Feega Cloud, from €20 a month for the whole team, with unlimited seats and editors and viewers included.',
          support: 'Selection, text and property edits, with source mapping through components. SvelteKit collections come from plain folders and mdsvex routes.',
          bestFor: 'A SvelteKit site with copy in components and a folder of markdown, edited by the developer or a client.',
          drawback: 'Text from a prop or a constant is refused, {#each} items cannot be reordered one by one, and there is no API for other apps.',
          source: [DOCS_CMS, DOCS_COLLECTIONS, DOCS_STUDIO, FEEGA_PRICING]
        }
      )
    },
    {
      heading: 'Decap CMS: the free admin page with a SvelteKit guide',
      html: entry(
        `<p>Decap is a React app that wraps Git operations, so it runs on its own admin route and edits files in the repository. Its install page lists a Svelte and SvelteKit guide, next to guides for Next.js and Nuxt. You place the admin files in <code>static/admin</code> following that guide, write <code>config.yml</code> with your collections, and pick a login backend.</p>
<p>Content stays in the repo as Markdown or data files that your load functions already know how to import.</p>`,
        {
          type: 'Git-based, files in the repository, through an admin page.',
          from: 'Free software under the MIT license. Hosting and authentication are your own.',
          support: 'A Svelte and SvelteKit guide is listed on the install page.',
          bestFor: 'A SvelteKit blog or docs site with Markdown content and editors who already have Git accounts.',
          drawback: 'Hand-written config, a login through a Git host or gateway, and an admin screen that is not your design.',
          source: [DECAP_INTRO, DECAP_INSTALL]
        }
      )
    },
    {
      heading: 'Storyblok: a visual editor if you can live with a Svelte quickstart',
      html: entry(
        `<p>Storyblok is a hosted headless CMS with a visual editor included on every plan. Its guides list Astro, Next.js and Nuxt with full sections, and a Svelte quickstart, without naming SvelteKit. A SvelteKit app can fetch its content over the API from a load function, but the guidance for visual preview and routing was not on the page we read.</p>`,
        {
          type: 'Headless, hosted, with a visual editor.',
          from: 'Starter is free with one seat. Growth is $99 a month, or $90.75 billed annually, checked 12 December 2026.',
          support: 'A Svelte quickstart. SvelteKit is not named on the guides page.',
          bestFor: 'A marketing team that builds pages from blocks and wants a visual editor.',
          drawback: 'Less SvelteKit guidance than for other frameworks, and plan limits on seats and traffic.',
          source: [STORYBLOK_PRICING, STORYBLOK_GUIDES]
        }
      )
    },
    {
      heading: 'Strapi: an open-source API you host yourself',
      html: entry(
        `<p>Strapi calls itself an open-source headless CMS with REST and GraphQL content APIs, a plugin system and a built-in user and permissions model. Its intro page does not name frameworks, so SvelteKit support comes down to the fact that a load function can fetch from an HTTP API. That is our reading and not a statement from Strapi.</p>
<p>The Community edition is MIT licensed. Growth is $45 a month with three users, and extra users are $15 each.</p>`,
        {
          type: 'Headless, open source, self-hosted or on Strapi Cloud.',
          from: 'Community is free. Growth is $45 a month, checked 12 December 2026.',
          support: 'No framework named on the page we read. Any client that can call REST or GraphQL can use it.',
          bestFor: 'Teams who want an editable API with roles, and who can run a Node service.',
          drawback: 'A second service to host, secure and update, apart from your SvelteKit app.',
          source: [STRAPI_DOCS, STRAPI_PRICING]
        }
      )
    },
    {
      heading: 'Directus: an admin on top of your database',
      html: entry(
        `<p>Directus describes itself as a backend platform and says it has guides for connecting a frontend, covering data fetching, authentication and live preview. The page we read did not list the frameworks. It can be self-hosted on every tier, and the pricing page offers an Open Innovation Grant: free for organizations under $5M in annual revenue and fewer than 50 employees, with Cloud at $99 a month.</p>
<p>The pricing page contradicted itself on the Team plan, with $588 a month in the table and $499 in the FAQ, so check it on the day you buy.</p>`,
        {
          type: 'Backend and admin app, self-hosted or Cloud.',
          from: 'Core on Cloud is $99 a month, or $89 billed yearly. Self-hosting is free under the grant above. Checked 12 December 2026.',
          support: 'Frontend guides exist, and none was named on the docs page we read.',
          bestFor: 'A SvelteKit app with a real database where editors need an admin and permissions.',
          drawback: 'Another backend to run, and licence terms that depend on company size.',
          source: [DIRECTUS_PRICING, DIRECTUS_DOCS]
        }
      )
    },
    {
      heading: 'Which one for which SvelteKit project',
      html: `<p>A personal site, a docs site or a small studio site with Markdown posts fits Decap or Feega, with the choice depending on whether you want a separate admin (Decap) or editing in the page and in the editor (Feega). A site that needs roles, relations and an API for several clients points to Strapi or Directus, and a team that wants a visual page builder points to Storyblok.</p>
<p>Treat the missing SvelteKit guides as a cost: with the three API tools you write the fetching and the preview yourself.</p>`
    },
    {
      heading: 'The editor in a SvelteKit project',
      html: `<p>The editor opens your project and shows the running page next to the layers and properties.</p>`,
      editor: EditorShotId.SvelteKit
    }
  ],
  checked: BEST_CHECKED,
  howChecked: `<p>We make Feega, so Feega is first under a rule we stated above. On 12 December 2026 we read the pricing and docs pages of Decap CMS, Storyblok, Strapi and Directus, plus the Feega docs for SvelteKit, CMS mode and Studio. Where a vendor page did not name SvelteKit, we said so and did not fill the gap from memory. The Strapi and Directus entries are the least certain on framework support, and the Directus pricing page was inconsistent with itself. We did not install any alternative.</p>`,
  tryIt: [
    'Open your SvelteKit project in VS Code with Feega installed, or run npx feega in its folder.',
    'Switch to CMS, open a page, change a heading and press Enter.',
    'If you keep markdown in a folder such as posts, open it under Collections.',
    'Look at Changes for the line that moved, then decide if you also need an API.'
  ],
  mistakes: [
    { q: 'Assuming every CMS has a SvelteKit guide.', a: 'Several well known tools name other frameworks first. Check the vendor guide before you commit.' },
    { q: 'Adding a backend when the content is a folder of markdown.', a: 'Decap or Feega work on the files you have, with no service to run.' },
    { q: 'Expecting Feega to reorder items in an each block.', a: 'It cannot do that one by one. Change the data.' },
    { q: 'Ignoring the licence terms of a self-hosted tool.', a: 'Directus ties free self-hosting to company size on its pricing page. Read it.' }
  ],
  questions: [
    { q: 'What is the best CMS for SvelteKit?', a: 'For markdown in a repo, Decap or Feega. For an API with roles, Strapi or Directus. For a visual page builder, Storyblok.' },
    { q: 'Does SvelteKit have a built-in CMS?', a: 'No. It routes and loads data, and leaves content storage to you.' },
    { q: 'Can I use mdsvex with these?', a: 'Feega finds +page.md routes written with mdsvex. For the other tools we did not check.' },
    { q: 'Is Feega free for SvelteKit?', a: 'The editor is free. Studio for clients is part of Feega Cloud, from €20 a month for the whole team, with unlimited seats and editors and viewers included.' }
  ],
  sources: [DECAP_INTRO, DECAP_INSTALL, STORYBLOK_PRICING, STORYBLOK_GUIDES, STRAPI_PRICING, STRAPI_DOCS, DIRECTUS_PRICING, DIRECTUS_DOCS, DOCS_CMS, DOCS_COLLECTIONS],
  readNext: ['/best/cms-for-astro', '/best/cms-for-nuxt', '/features/git-based-cms', '/for/sveltekit', '/alternatives/decap-cms', '/download']
};
