import { ArticleKind, CalloutTone, DiffSign, VisualKind, diff, table, type Article, type Rich, type Source } from './alternative';
import { cite } from './extras/sources';
import { OWN_STEPS } from './rich/shared';

export const FEATURES_CHECKED = '2026-12-12';

const DOWNLOAD = { text: 'Try the editor on your own project in two minutes: install the extension, or run npx feega in the project folder.', label: 'Download Feega', href: '/download' };

const TINA_DOCS: Source = { label: 'TinaCMS docs', href: 'https://tina.io/docs/' };
const TINA_PRICING: Source = { label: 'TinaCMS pricing', href: 'https://tina.io/pricing' };
const TINA_VISUAL: Source = { label: 'TinaCMS: visual editing', href: 'https://tina.io/docs/contextual-editing/overview' };
const DECAP_INTRO: Source = { label: 'Decap CMS: introduction', href: 'https://decapcms.org/docs/intro/' };
const DECAP_CONFIG: Source = { label: 'Decap CMS: configuration options', href: 'https://decapcms.org/docs/configuration-options/' };
const NGROK_DOCS: Source = { label: 'ngrok: what is ngrok', href: 'https://ngrok.com/docs/what-is-ngrok' };
const NGROK_PRICING: Source = { label: 'ngrok pricing', href: 'https://ngrok.com/pricing' };
const LIVE_SHARE_SERVER: Source = { label: 'Microsoft: share a server in Visual Studio Code', href: 'https://learn.microsoft.com/en-us/visualstudio/liveshare/use/share-server-visual-studio-code' };
const FEEGA_CMS: Source = { label: 'Feega docs: CMS', href: 'https://docs.feega.app/editing/content/' };
const FEEGA_COLLECTIONS: Source = { label: 'Feega docs: Markdown collections', href: 'https://docs.feega.app/editing/markdown-collections/' };
const FEEGA_LIVE: Source = { label: 'Feega docs: Collaborate live', href: 'https://docs.feega.app/editing/collaborate-live/' };
const FEEGA_INVITE: Source = { label: 'Feega docs: Invite client', href: 'https://docs.feega.app/more/invite-client/' };

const FRONT_MATTER = diff(
  [DiffSign.Keep, '---'],
  [DiffSign.Remove, 'title: "Spring opening hours"'],
  [DiffSign.Add, 'title: "Spring opening hours, updated"'],
  [DiffSign.Keep, 'date: 2026-03-02'],
  [DiffSign.Remove, 'draft: true'],
  [DiffSign.Add, 'draft: false'],
  [DiffSign.Keep, '---']
);

const HEADLINE = diff(
  [DiffSign.Keep, '<section class="hero">'],
  [DiffSign.Remove, '  <h1>Fresh bread, every morning</h1>'],
  [DiffSign.Add, '  <h1>Fresh bread, from six every morning</h1>'],
  [DiffSign.Keep, '</section>']
);

const tinaRich: Rich = {
  verdict:
    'TinaCMS is a fair choice when you want a content model with typed collections, a GraphQL API and a hosted backend that your editors log in to. Feega covers a narrower job: it edits the text, images and Markdown that already sit in your repo, from the editor you use for the code, and it does not ask you to describe your content in a schema file first. If you need a queryable content layer, pick Tina. If you want editors to change what is already there, look at Feega.',
  snapshotHeading: 'TinaCMS and Feega at a glance',
  snapshot: table(
    ['', 'TinaCMS', 'Feega CMS mode'],
    [
      ['Where content lives', 'Markdown, MDX and JSON files in Git', 'Your source files and Markdown or MDX in Git'],
      ['Setup', 'A schema in tina/config.ts and a backend', 'Open the project and switch to CMS'],
      ['Editing', 'A form, plus visual editing for React', 'A form and the live page, for the stacks Feega supports'],
      ['API for your pages', 'Generated GraphQL client', 'None. Your pages read their content as they do now'],
      ['Client access', 'Tina Cloud or your own backend', 'Studio, with a team and your GitHub connection'],
      ['Cost', 'Free for 2 users, Team $24 per project a month', 'Editor free. Cloud free for a limited time, then €15 per editor a month']
    ]
  ),
  takeaways: [
    'Both keep content in your Git repository, and a change is a commit.',
    'TinaCMS adds a schema, a GraphQL API and a hosted backend. Feega adds none of the three.',
    'Feega edits text that is already in your markup, so there is nothing to model first.',
    'Tina has the better answer when other apps must query your content.'
  ],
  tables: [
    {
      heading: 'What you set up before an editor can start',
      head: ['Step', 'TinaCMS', 'Feega'],
      rows: [
        ['Describe content types', 'Write collections and fields in tina/config.ts', 'Nothing for pages. Collections are read from your schema or front matter'],
        ['Connect a backend', 'Tina Cloud or self-hosted', 'Sign in and connect GitHub for the team, only for Studio'],
        ['Make pages editable', 'Query through the generated client and wire useTina for visual editing', 'None for page text. One script line for Studio on a live site'],
        ['Invite an editor', 'Add a user to the project', 'Invite by email as a content editor, free'],
        ['Publish', 'Commit to the branch, with an editorial workflow on Team', 'Publish commits all drafts in one commit']
      ],
      callout: { tone: CalloutTone.Note, title: 'Checked 12 December 2026', text: 'Tina facts come from its docs and pricing page on that date. Plans change, so check the source.' }
    }
  ],
  highlights: [
    {
      heading: 'A schema first, or the page first',
      paragraphs: [
        'In TinaCMS you define content in tina/config.ts: collections with names, folders and fields. The editor then shows forms built from that schema, and your pages fetch their data through a generated GraphQL client. That is a good design when content is structured and used in many places, because the model is explicit.',
        'Feega starts from the page. The form is generated from the markup of the page, so a headline, a paragraph and an image become fields without a schema. For Markdown folders it reads your existing schema when one exists, as in Astro content collections, and the front matter when it does not.'
      ],
      visual: { kind: VisualKind.Diff, file: 'content/posts/spring-hours.md', lines: FRONT_MATTER },
      caption: 'An edit to a Markdown entry. Only the lines that changed are rewritten, and the order of the front matter stays.'
    },
    {
      heading: 'Visual editing in both, built differently',
      paragraphs: [
        `${cite(TINA_VISUAL)} says the site and the editor sit side by side and the page updates as you edit, once page data is re-hydrated. In React that is done with the useTina hook, and React is the framework it names as supported, with Vue in progress.`,
        'Feega edits the running page directly. Click a text, type, and the source line changes. It does this for the stacks it supports, and it refuses text that comes from code, such as a prop or a translation key. The trade is clear: Tina can edit content that is fetched from its data layer, while Feega edits only what is written in markup or Markdown.'
      ],
      visual: { kind: VisualKind.Diff, file: 'src/pages/index.astro', lines: HEADLINE },
      caption: 'A headline edit in a component, the kind of change that does not need a content model.'
    },
    {
      heading: 'The editor lives in your editor',
      paragraphs: [
        'A developer using Feega switches the top bar from Design to CMS in the same window where the code is. Layout, styles and content are one tool. A client does not need the code editor, so they use Studio, the same CMS screen on the live site, with drafts shared with the team and a publish step that commits through your GitHub connection.',
        'Tina separates the roles differently. Developers define the schema in code, and editors work in the Tina admin. If your team already thinks in terms of a content model, that separation is useful.'
      ],
      visual: {
        kind: VisualKind.Flow,
        them: { title: 'TinaCMS', steps: ['Define the schema', 'Query data in pages', 'Editors use the Tina admin', 'Save commits to Git'] },
        us: { title: 'Feega', steps: ['Open the project', 'Switch to CMS', 'Edit the form or the page', 'Publish commits to Git'] }
      },
      caption: 'The two paths, in plain words.'
    }
  ],
  cost: {
    heading: 'What each costs, with a date',
    paragraphs: [
      `On 12 December 2026 ${cite(TINA_PRICING)} lists a free plan with two users and unlimited projects, Team at $24 a project a month with an editorial workflow, and Business at $249 a project a month. Prices are per project.`,
      'Feega is free in the editor. Studio, shared drafts and roles are in Feega Cloud, free for a limited time and then €15 per editor a month, with content editors and viewers free. The prices count different things, a project for Tina and an editor for Feega, so compare them on your own team size.'
    ]
  },
  stepsHeading: 'Try Feega CMS mode on your project in four steps',
  steps: [
    OWN_STEPS[0],
    { title: 'Switch to CMS', text: 'Use the switch in the top bar. Pages and Markdown collections appear on the left.' },
    { title: 'Edit a page', text: 'Change a headline in the form and press Enter. The source line changes and the preview follows.' },
    { title: 'Read the diff', text: 'Open Changes, keep the edit or undo it, and commit with your own tools.' }
  ],
  closing: 'If you can name your content model today, Tina is built for that. If you cannot, and the content is already in your pages, start by editing what is there.',
  moreQuestions: [
    { q: 'Is Feega a headless CMS?', a: 'No. It has no content API and no content store. Your site reads its content the way it does now.' },
    { q: 'Can editors use Feega without Git?', a: 'Yes. Clients use Studio on the live site and never see GitHub. Your team connects GitHub once.' },
    { q: 'Does Feega support Tina’s collections?', a: 'We do not claim it. Feega finds Markdown collections in Astro, Contentlayer, Velite, Nuxt Content and plain folders. We have not tested Tina projects.' }
  ]
};

const decapRich: Rich = {
  verdict:
    'Decap CMS is a long-standing open-source answer for static sites: a React admin app in your site that edits files in your repo through the GitHub, GitLab or Bitbucket APIs. If you want a separate /admin screen with a config file and editors who log in through Git, it does that. Feega edits the same kind of content, but from the project and the live page, with a live preview of your own components and no admin app to ship.',
  snapshotHeading: 'Decap CMS and Feega at a glance',
  snapshot: table(
    ['', 'Decap CMS', 'Feega CMS mode'],
    [
      ['What it is', 'An open-source React app that wraps Git operations', 'A mode of the Feega editor, plus Studio for clients'],
      ['License', 'MIT', 'Apache-2.0'],
      ['Content', 'Files in your Git repository', 'Source files and Markdown in your Git repository'],
      ['Configuration', 'config.yml with collections and fields, in your admin folder', 'None for pages. Markdown schema or front matter is read'],
      ['Login', 'GitHub, GitLab, Bitbucket and other backends', 'Feega account and team GitHub connection'],
      ['Cost', 'Free software, backend and hosting are yours', 'Editor free. Cloud free for a limited time, then €15 per editor a month']
    ]
  ),
  takeaways: [
    'Decap ships as an admin page inside your site. Feega sits in your editor and, for clients, on the live site in Studio.',
    'Decap needs a config.yml that lists every collection and field. Feega reads pages and Markdown as they are.',
    'Decap is free and MIT. Its login runs through your Git host or a gateway you set up.',
    'Pick Decap when you want a plain /admin page and no vendor in the loop.'
  ],
  tables: [
    {
      heading: 'What changes on your side',
      head: ['Question', 'Decap CMS', 'Feega'],
      rows: [
        ['Where does the editor UI live?', 'In your site, in an admin folder you deploy', 'In your code editor, and in Studio for clients'],
        ['How are fields defined?', 'In config.yml, per collection', 'From the markup of a page, and the schema or front matter of a collection'],
        ['Who signs in?', 'Editors with access to the Git host through a backend', 'Clients with a Feega account invited to your team'],
        ['Preview of your design', 'Preview links to the site, and a preview pane per collection', 'The real page, beside the form'],
        ['Cost of an editor', 'None from Decap. Your backend may charge', 'Content editors are free']
      ],
      callout: { tone: CalloutTone.Note, title: 'Checked 12 December 2026', text: 'Decap facts come from its introduction and configuration pages on that date.' }
    }
  ],
  highlights: [
    {
      heading: 'An admin folder, or your own editor',
      paragraphs: [
        `${cite(DECAP_INTRO)} describes Decap as an open-source app that stores content in your Git repository, with editors' changes as commits. You add two files to your site and connect a backend. ${cite(DECAP_CONFIG)} says the config.yml goes in the folder where you open the editor UI, usually /admin, and that collections are required, each with a folder or files setting and fields.`,
        'With Feega there is no file to add to the site for the editor itself. You open the project and switch to CMS. For a client on a live site you add one script line, so Studio can load, and invite them from the Share menu.'
      ],
      visual: { kind: VisualKind.Diff, file: 'content/posts/spring-hours.md', lines: FRONT_MATTER },
      caption: 'The result of an edit in either tool is a change to a content file in Git.'
    },
    {
      heading: 'Login and who can publish',
      paragraphs: [
        'Decap authenticates through your Git host, using GitHub, GitLab or Bitbucket, among other backends. That keeps everything in tools you already control and means an editor needs access on the Git side or through a gateway you run.',
        'Feega puts a team layer in front. Your team connects GitHub once, clients are invited by email as content editors, and a client never sees GitHub or a token. Publish commits all drafts in one commit that names the person who published, and a publish policy can hold images and data for approval.'
      ],
      visual: {
        kind: VisualKind.Flow,
        them: { title: 'Decap CMS', steps: ['Editor logs in through the Git host', 'Edits a collection', 'Saves as a commit or enters the workflow', 'Site rebuilds'] },
        us: { title: 'Feega Studio', steps: ['Client opens the live site', 'Edits text in place', 'Draft is shared with the team', 'Publish commits and the site rebuilds'] }
      },
      caption: 'Two ways to get a client edit into a repository.'
    },
    {
      heading: 'Editing a headline without a collection',
      paragraphs: [
        'A marketing page with a hero line is not a collection in Decap until you model it as one, usually as a file collection with fields. That is clear and explicit work.',
        'Feega edits that headline where it is written. It also refuses when it cannot be sure, for example when the text comes from a variable, and tells the client to ask you.'
      ],
      visual: { kind: VisualKind.Diff, file: 'src/pages/index.astro', lines: HEADLINE },
      caption: 'One headline, one line changed.'
    }
  ],
  cost: {
    heading: 'What each costs',
    paragraphs: [
      `Decap is free software under the MIT license, per ${cite(DECAP_INTRO)}. What you pay for is hosting and any authentication backend you pick.`,
      'Feega is free in the editor. Studio, shared drafts and roles are in Feega Cloud, which is free for a limited time and then €15 per editor a month as of December 2026, with content editors and viewers free. Check the pricing page for current figures.'
    ]
  },
  stepsHeading: 'Try Feega CMS mode on your project in four steps',
  steps: [
    OWN_STEPS[0],
    { title: 'Switch to CMS', text: 'Pages and Markdown collections appear on the left.' },
    { title: 'Edit and press Enter', text: 'The change is written into the file, and the preview shows it.' },
    { title: 'Invite a client', text: 'Open Share, press Handoff and enter the client address.' }
  ],
  closing: 'Decap gives you an admin app and a config file you own outright. Feega gives you the same kind of edit from the page itself.',
  moreQuestions: [
    { q: 'Can I run both?', a: 'They both write to files in the same repository, so they can coexist. Keep edits on separate branches if two people work at once.' },
    { q: 'Does Feega replace the editorial workflow?', a: 'Feega has drafts, Publish, Schedule and a publish policy with approval. It is its own flow, and not a copy of Decap’s.' },
    { q: 'Do my editors need a GitHub account?', a: 'Not with Studio. Your team connects GitHub, and clients sign in to Feega.' }
  ]
};

const relayRich: Rich = {
  verdict:
    'ngrok and Live Share solve different problems from each other and from Feega. ngrok gives any local service a public address. Live Share, per Microsoft’s docs, lets guests reach a port you share while you work together in the editor. Feega live share shows your running design to a reviewer and lets them edit it, with roles, comments and a diff for every change. For design review of a local app, Feega is closer. For a webhook, a database or an API, use a tunnel.',
  snapshotHeading: 'ngrok, Live Share and Feega at a glance',
  snapshot: table(
    ['', 'ngrok', 'VS Code Live Share', 'Feega live share'],
    [
      ['Job', 'Expose a local service on a public URL', 'Share a session and local ports with collaborators', 'Share the running app for review and editing'],
      ['Who opens it', 'Anyone with the URL', 'Collaborators you invite', 'Anyone with the link, or team only'],
      ['Editing', 'None built in', 'Shared code editing', 'Visual edits written to files, applied by the host'],
      ['Comments and review', 'No', 'No', 'Comments and review rounds'],
      ['Secret files', 'Whatever your server serves', 'Whatever you share', '.env, .git, keys and other protected paths refused'],
      ['Free plan', '3 endpoints, 1 GB out, 1 dev domain', 'Check Microsoft’s page', 'Editor free, link needs a team seat, free for a limited time']
    ]
  ),
  takeaways: [
    'ngrok is a tunnel. It exposes a port and does not know what is behind it.',
    'Live Share shares a coding session and can share a server port with the guests in it.',
    'Feega live share is for design review: a link to the running app, with roles, comments and edits that become diffs.',
    'Use a tunnel when the thing you share is not a page, such as a webhook receiver.'
  ],
  tables: [
    {
      heading: 'Which tool for which situation',
      head: ['Situation', 'ngrok', 'Live Share', 'Feega'],
      rows: [
        ['A client should see and comment on a page', 'Works, with no review tools', 'The client needs the editor', 'Fits'],
        ['A teammate should pair on code', 'Not designed for it', 'Fits', 'Not designed for it'],
        ['Stripe must reach your local webhook', 'Fits', 'Not designed for it', 'Not designed for it'],
        ['A designer should nudge spacing live', 'No editing', 'Possible in code', 'Fits'],
        ['A remote agent should edit the open app', 'No', 'No', 'Fits, through the Feega connector']
      ],
      callout: { tone: CalloutTone.Note, title: 'Checked 12 December 2026', text: 'ngrok figures come from its pricing page and docs on that date. Live Share details come from Microsoft’s documentation.' }
    }
  ],
  highlights: [
    {
      heading: 'A tunnel and a review link are not the same thing',
      paragraphs: [
        `${cite(NGROK_DOCS)} says ngrok exposes a service running on your machine to the internet through a public URL, even behind a NAT or a firewall, with no port forwarding or DNS changes. That is all it does, and it does it for any service.`,
        'Feega live share is built for one kind of service, the app you are editing. Because it is built for that, the relay knows who the visitor is and can say no. Viewers send read requests only, secret files and key files are refused, and the people who can open the link are listed and can be removed.'
      ],
      visual: {
        kind: VisualKind.Flow,
        them: { title: 'Tunnel', steps: ['Run the dev server', 'Start the tunnel', 'Send the public URL', 'Visitors see whatever the server serves'] },
        us: { title: 'Feega live share', steps: ['Run the app in Feega', 'Press Share', 'Send the link', 'Visitors join as editors or viewers'] }
      },
      caption: 'The same first step, a different second half.'
    },
    {
      heading: 'Live Share is about code, not review',
      paragraphs: [
        `${cite(LIVE_SHARE_SERVER)} describes how a host picks a local port and shares it, and how guests then open it on their own localhost. Guests join a coding session, which is a different thing from reviewing a page.`,
        'A reviewer who is not a developer rarely wants that. Feega gives them a link in a browser, a Comments tab and, if you promote them, an edit bar. Every applied edit is listed with their name in Changes, and you can revert it.'
      ],
      visual: { kind: VisualKind.Diff, file: 'src/lib/Hero.svelte', lines: diff([DiffSign.Keep, '.cta {'], [DiffSign.Remove, '  padding: 12px 20px;'], [DiffSign.Add, '  padding: 14px 24px;'], [DiffSign.Keep, '}']) },
      caption: 'A reviewer’s edit as you see it afterwards: a plain diff in your file.'
    },
    {
      heading: 'Limits you should know before you pick',
      paragraphs: [
        'Feega live share needs your computer on and the editor open. It admits ten people at a time, and at most seven of them guests. It needs a signed-in team with a seat, though for a limited time links are free for every team. A link that stops hearing from your editor shows the last snapshot after three minutes.',
        'A tunnel such as ngrok is not tied to an editor and forwards any service. If you need a stable public address for a service, a tunnel or a deploy is the right tool.'
      ],
      visual: {
        kind: VisualKind.Flow,
        them: { title: 'When a tunnel wins', steps: ['Webhook receiver', 'Mobile app against a local API', 'Demo of a backend'] },
        us: { title: 'When Feega wins', steps: ['Design review with a client', 'Spacing and copy changes live', 'Agent edits to the open app'] }
      },
      caption: 'A short rule of thumb.'
    }
  ],
  cost: {
    heading: 'What each costs, with a date',
    paragraphs: [
      `On 12 December 2026 ${cite(NGROK_PRICING)} lists a free plan with 3 endpoints, 1 GB of data transfer out and one development domain, and a Hobbyist plan from $10 a month, or $8 billed yearly.`,
      'For a limited time Feega links and real-time collaboration are free for every team. Afterwards live share needs a seat at €15 per editor a month, or €12 annually, and content editors and viewers are free. Live Share is a Microsoft extension, so read their current terms on their pages.'
    ]
  },
  stepsHeading: 'Share a local app for review in four steps',
  steps: [
    OWN_STEPS[0],
    { title: 'Sign in and press Share', text: 'Name the project, choose Anyone with the link or Collaborators only, and press Start live link.' },
    { title: 'Send the link', text: 'The reviewer opens it in a browser. Use Who is here to make someone an editor.' },
    { title: 'Review the changes', text: 'Open Changes to see each edit with its author, and revert any of them.' }
  ],
  closing: 'Pick the tool that matches what you are sharing: a service, a coding session or a page under review.',
  moreQuestions: [
    { q: 'Can I use ngrok and Feega together?', a: 'Yes, for different needs. Use a tunnel for a webhook and live share for design review.' },
    { q: 'Does the visitor need an account?', a: 'No. With Anyone with the link, a visitor can continue as a guest, as a viewer. Collaborators only needs a team account.' },
    { q: 'Can a remote agent join?', a: 'Claude can read and edit the open session through the Feega connector, if your account is connected to GitHub with push rights.' }
  ]
};

const common = {
  kind: ArticleKind.Single,
  checked: FEATURES_CHECKED
} as const;

export const FEATURE_ARTICLES: Readonly<Record<string, Article>> = {
  tinacms: {
    ...common,
    title: 'TinaCMS alternative that edits the repo you already have',
    description: 'TinaCMS models content with a schema and a GraphQL API. Feega edits text and Markdown already in your repo. How they differ, with dates and limits.',
    heading: 'A TinaCMS alternative that edits your repo as it is',
    hook: 'Keep TinaCMS for a content model. Edit what is already written without one.',
    lead: 'Keep TinaCMS if you want typed collections, a GraphQL API and a hosted backend your editors log in to. Feega edits the words, images and Markdown already in your <a href="/features/git-based-cms">repository</a>, from your code editor, with no schema to write first.',
    pickThem: { name: 'TinaCMS', points: ['You want a content model other apps can query.', 'Your editors work in a separate admin.', 'Your site is React and you want its visual editing.'] },
    pickFeega: ['The content is already in your pages and Markdown files.', 'You want no schema file and no API layer.', 'Developers and clients should share one tool.'],
    sections: [
      {
        heading: 'Where they overlap',
        html: `<p>Both keep content in Git. ${cite(TINA_DOCS)} says content is saved as Markdown, MDX and JSON files, and that each change made in the CMS creates a commit. Feega writes changes into your source files and Markdown, and a client's Publish in Studio commits through your team's GitHub connection. In both, leaving is easy, because the content never left your repository. See the <a href="/features/git-based-cms">CMS feature page</a> and the <a href="/alternatives/decap-cms">Decap CMS comparison</a> for the same question against another tool.</p>`,
        cta: DOWNLOAD
      },
      {
        heading: 'Where Feega stops',
        html: `<p>Feega has no content API, no hosted content store and no content model builder. Text that comes from a prop, a loop or a translation key is read only. On a team site, links and images are not shared drafts yet. If other apps must read your content, ${cite(TINA_DOCS)} describes a GraphQL API with a generated client, and Feega has nothing like it. See <a href="/pricing">pricing</a> for the plan that adds Studio, and the <a href="/features">features overview</a> for the rest.</p>`,
        callout: { tone: CalloutTone.Warning, title: 'Not a headless CMS', text: 'If a mobile app or a second site needs your content over an API, keep a headless CMS for it.' },
        cta: { text: 'The CMS docs list every field type, limit and the publish policy.', label: 'Read the CMS docs', href: FEEGA_CMS.href }
      }
    ],
    mistakes: [
      { q: 'Comparing a content model with a page editor.', a: 'They answer different questions. Tina asks what your content is. Feega asks where it is written.' },
      { q: 'Judging price per project against price per editor.', a: 'Tina Team is $24 a project a month. Feega Cloud is €15 per editor a month after its free period. Count your own team.' },
      { q: 'Assuming visual editing means the same in both.', a: 'Tina updates pages from its data layer. Feega writes to markup and Markdown.' }
    ],
    questions: [
      { q: 'Is TinaCMS free?', a: 'It has a free plan for two users, per its pricing page on 12 December 2026. Paid plans start at $24 a project a month.' },
      { q: 'Does Feega need a schema?', a: 'No for pages. For Markdown collections it reads a schema if your tool has one and the front matter if not.' }
    ],
    sources: [TINA_DOCS, TINA_PRICING, TINA_VISUAL, FEEGA_CMS, FEEGA_COLLECTIONS, FEEGA_INVITE]
  },
  'decap-cms': {
    ...common,
    title: 'Decap CMS alternative with a visual editor and Studio',
    description: 'Decap CMS is an admin app and a config.yml for Git-based sites. Feega edits pages in the real layout, with Studio for clients. Compared with limits.',
    heading: 'A Decap CMS alternative for clients who edit live pages',
    hook: 'Keep Decap for an admin page you own. Edit in the page itself.',
    lead: 'Keep Decap CMS if you want a free, MIT-licensed admin page, a config file and editors who log in through your Git host. Feega edits <a href="/features/git-based-cms">pages and Markdown</a> in your repository from your editor, and clients use Studio on the live site.',
    pickThem: { name: 'Decap CMS', points: ['You want a plain admin page and no vendor.', 'Your editors already have Git accounts.', 'You are happy to maintain a config.yml.'] },
    pickFeega: ['Editors should change text on the page itself.', 'Clients should never touch Git.', 'You want one tool for design and content.'],
    sections: [
      {
        heading: 'Where they overlap',
        html: `<p>Both write to your repository. ${cite(DECAP_INTRO)} says content is stored in your Git repository alongside your code and editors' changes are commits, and that Decap is not tied to Netlify. Feega's Publish makes one commit with the author named. Neither adds a second copy of your content. The <a href="/alternatives/tinacms">TinaCMS comparison</a> covers the other Git-based CMS.</p>`,
        cta: DOWNLOAD
      },
      {
        heading: 'Where Feega stops',
        html: `<p>Feega is not a drop-in replacement for a Decap config. It has no widgets library and no per-collection field definitions you write by hand. Its Markdown support follows the stacks it finds, and your content folders must match one of them. On a team site, links and images are not drafts yet. Studio is part of Feega Cloud, free for a limited time and then €15 per editor a month, see <a href="/pricing">pricing</a>, while Decap itself costs nothing. Read ${cite(DECAP_CONFIG)} for what Decap adds. See the <a href="/features/realtime-collaboration">collaboration page</a> for working together on the same app.</p>`,
        callout: { tone: CalloutTone.Warning, title: 'Different cost shape', text: 'Decap is free software, and your backend or host may cost money. Feega charges per developer seat for Studio.' },
        cta: { text: 'Invite client explains the Handoff step in full.', label: 'Read the Invite client docs', href: FEEGA_INVITE.href }
      }
    ],
    mistakes: [
      { q: 'Counting Decap as free in every sense.', a: 'The software is free. Hosting and authentication are yours to arrange.' },
      { q: 'Moving all content to Feega at once.', a: 'Both write to files. Start with one page or one folder.' },
      { q: 'Forgetting that Studio needs a script line.', a: 'The Handoff step adds it. You deploy it before the client can edit.' }
    ],
    questions: [
      { q: 'Is Decap CMS still Netlify CMS?', a: 'It was renamed Decap CMS in February 2023, per its introduction page, and is not tied to Netlify.' },
      { q: 'Does Feega read my config.yml?', a: 'No. Feega finds Markdown collections through Astro, Contentlayer, Velite, Nuxt Content or plain folders.' }
    ],
    sources: [DECAP_INTRO, DECAP_CONFIG, FEEGA_CMS, FEEGA_COLLECTIONS, FEEGA_INVITE, TINA_DOCS]
  },
  'ngrok-and-vs-code-live-share': {
    ...common,
    title: 'ngrok and VS Code Live Share alternative for design review',
    description: 'ngrok exposes a port, Live Share shares a coding session. Feega live share gives reviewers a link to your running app. What each does and costs.',
    heading: 'An ngrok and VS Code Live Share alternative for design review',
    hook: 'Use a tunnel for services. Use a review link when the thing you share is a page.',
    lead: 'Keep ngrok when you need a public address for any local service, and Live Share when a teammate should join your coding session. For a reviewer who should see and change your <a href="/features/live-share">running app</a>, Feega live share is built for it.',
    pickThem: { name: 'ngrok or Live Share', points: ['You expose a webhook, an API or a database.', 'A teammate should write code with you.', 'You do not want an account on another service.'] },
    pickFeega: ['A client or designer reviews a page.', 'Reviewers should comment and, if allowed, edit.', 'Every edit should be a reviewable diff.'],
    sections: [
      {
        heading: 'Where they overlap',
        html: `<p>All three make something on your computer reachable by someone else. ${cite(NGROK_DOCS)} describes ngrok as a way to expose a service through a public URL, and ${cite(LIVE_SHARE_SERVER)} describes sharing a local port with guests in a session. Feega live share also reaches your dev server, through a relay, and it only ever shares the app open in the editor. For presence and roles inside that session, see <a href="/features/realtime-collaboration">collaboration</a>.</p>`,
        cta: DOWNLOAD
      },
      {
        heading: 'Where Feega stops',
        html: `<p>Feega needs your computer on and the editor open. It admits ten people at a time. It needs a signed-in team with a seat, see <a href="/pricing">pricing</a>, though links are free for every team for a limited time. It will not expose a webhook endpoint or a database. ${cite(NGROK_PRICING)} lists what ngrok includes in its free plan. For a comparison of design tools instead, read <a href="/alternatives/figma">Figma alternatives</a>.</p>`,
        callout: { tone: CalloutTone.Tip, title: 'Use two tools', text: 'A webhook test with a tunnel and a design review with live share can happen on the same afternoon.' },
        cta: { text: 'The collaborate live guide covers links, roles and limits.', label: 'Read the live share docs', href: FEEGA_LIVE.href }
      }
    ],
    mistakes: [
      { q: 'Sending a raw tunnel URL to a client.', a: 'They see whatever your server serves and can click anything. A review link adds roles and refuses secret paths.' },
      { q: 'Asking a client to install an editor extension.', a: 'Live Share guests join a coding session. A Feega link opens in a browser.' },
      { q: 'Leaving the link up overnight.', a: 'Sessions end after 30 minutes with nobody in them, or at their time limit.' }
    ],
    questions: [
      { q: 'Is ngrok free?', a: 'It has a free plan with 3 endpoints and 1 GB of transfer out, per its pricing page on 12 December 2026.' },
      { q: 'Does Live Share share a server?', a: 'Per Microsoft’s documentation, a host can share a local port, and guests open it on their own localhost.' }
    ],
    sources: [NGROK_DOCS, NGROK_PRICING, LIVE_SHARE_SERVER, FEEGA_LIVE, FEEGA_INVITE, FEEGA_CMS]
  }
};

export const FEATURE_RICH: Readonly<Record<string, Rich>> = {
  tinacms: tinaRich,
  'decap-cms': decapRich,
  'ngrok-and-vs-code-live-share': relayRich
};
