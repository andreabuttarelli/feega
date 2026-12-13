import { figure, type Topic } from '../topic';
import { FEEGA_SOURCE, MARKETPLACE } from '../shared';
import { DOCS_CMS, DOCS_COLLECTIONS, DOCS_DATA_VIEWS, DOCS_INVITE, DOCS_ROLES, DOCS_STUDIO_POST, FEATURES_CHECKED } from './shared';

const IMG = '/img/features';

export const CMS: Topic = {
  title: 'Git-based visual CMS for your codebase, no database | Feega',
  description: 'Edit pages, Markdown collections and data views from the repo you already have. Feega CMS mode writes to your files, and clients edit in Studio.',
  heading: 'A git-based visual CMS that works on your own codebase',
  hook: 'Switch the editor to CMS, edit the words as a form, and the change lands in your files.',
  short:
    'CMS mode is the second half of the Feega editor. It lists the pages, Markdown collections and data views of your repository, edits text and images as a form beside a live preview, and writes the result to your source files, and clients get the same screen in Studio without access to the code.',
  cover: figure(`${IMG}/cms-form.webp`, 'Feega in CMS mode: pages and data views listed on the left, the Home page as a form of text fields and an image in the middle, and a live preview of the page on the right', { width: 1200, height: 750 }),
  sections: [
    {
      heading: 'What CMS mode is',
      html: `<p>The top bar of the Feega editor has a switch with two modes, Design and CMS. Design is for how the page looks: spacing, colour, layout. CMS is for what the page says. The project is the same in both. Only the panels change.</p>
<p>In CMS mode the left side lists your content. Pages come first. Under them come the views of your data, grouped by where the rows come from: a database, an API or files. Pick a page and the middle of the screen becomes a form. Every text, image, video and link on that page is one input, grouped by the sections of the page. On the right is the live page, so you see the words in place.</p>
<p>There is no separate content store. The form reads the markup in your source and writes back into it. Change a headline, press Enter or click away, and the line in your component or template changes. The field says Saved, or says why it refused. What you type also shows in the preview on every keystroke before anything is written, and Escape drops it.</p>`,
      figure: figure(`${IMG}/cms-changes.webp`, 'Feega CMS mode on a testimonials collection shown as cards, with the Changes panel open on the right listing three edits and an Undo button next to each', { width: 1200, height: 750 })
    },
    {
      heading: 'Pages, collections and data in one list',
      html: `<p>Three kinds of content show up in the list.</p>
<p><strong>Pages.</strong> The text, images, videos and links written in the markup of each route. This works on text that sits in your templates, such as a heading in a Svelte, React, Vue or Astro file.</p>
<p><strong>Markdown and MDX collections.</strong> A folder of posts, changelog notes or docs, one file per entry. Feega finds them through Astro content collections, Contentlayer, Velite and Nuxt Content, and through plain folders such as <code>posts/</code> or <code>blog/</code> with front matter. Fields come from the schema when there is one, and from the front matter of the files when there is not. The entry editor shows the front matter as typed fields (text, date, switch, choice, tags, image, lists of objects) and the body as a visual editor with headings, lists, links, code blocks and images. A New post button creates the file, and Delete asks first. Folders that differ only by a language segment, such as <code>wiki/en</code> and <code>wiki/it</code>, appear as one collection with a language switch.</p>
<p><strong>Data views.</strong> A view is a small JSON file in <code>.feega/views/</code> that says where rows come from and how to draw them. Sources are a Postgres database (including Supabase), JSON from a URL or a route of your dev server, and files in the repository. It can be a table, cards, a list, a number or a chart. Feega runs the view on your machine, a Postgres query runs in a read-only transaction and accepts one SELECT, and keys stay in your environment files and never reach the page. A view can be edited as rows only when it is marked as writable, only for the columns it lists, and only after you confirm each change.</p>`
    },
    {
      heading: 'What is written, and what is not',
      html: `<p>Feega writes text that lives in your markup. When the words come from somewhere else, it refuses and says so. The text of a prop, a constant, a loop or a translation key is shown as set by the developer and stays read only. The same goes for a page you cannot reach, such as a modal or a logged-in view.</p>
<p>Limits depend on the kind of text. A headline is one line. A paragraph can have line breaks. A price needs a digit. A link has to be https, mailto, tel, a path or an anchor. Image replacement updates the source and drops the old size hints.</p>
<p>MDX is handled with care. Imports, components, tables, HTML and comments show as locked blocks. You can move or delete them but not change them, and they are written back exactly as they were. Front matter keeps its order and format, and only the lines you touch are rewritten, so the diff in git stays small.</p>`
    },
    {
      heading: 'Feega Studio: the same screen for clients',
      html: `<p>CMS mode can be given to a client. A client signs in, opens the site and sees only CMS: Pages and the views you allow. There is no mode switch and no developer panel. The role is enforced by the editor itself, so a client cannot send any other kind of edit.</p>
<p>Feega Studio is how this works for a live site. You add one script line to the site, or the client uses the Chrome extension. The client clicks a piece of text on the live site and types. The edit is saved as a draft shared with the whole team, and nothing goes live until someone presses Publish or Schedule. Publish commits every draft in one commit through your team's GitHub connection, and the commit names the person who published. Markdown collection edits, new posts and deletes land in the same commit. Scheduling covers page text only.</p>
<p>Before it writes, Feega reads the branch again. If the text changed in the repo since the site was deployed, or now appears in a different number of places, it writes nothing. A refusal is better than a wrong line.</p>
<p>The agency decides what a client can publish without approval, with a publish policy saved in <code>feega.content.json</code> at the root of the project. Text and links go live by default, while images, data and new sections wait for approval. Approve merges the change into the deploy branch, Reject sets the branch aside, and every published change has an Undo that adds a revert commit. Nothing is force-pushed.</p>`
    },
    {
      heading: 'Setting up a client in one step',
      html: `<p>The Share menu in the editor has a Handoff button. It reads the GitHub remote and deploy branch from your project, finds the public address of the site from your deploy config, adds the Feega script and the <code>frame-ancestors</code> header for your framework and host, registers the site for your team and sends one invite per email with the Content editor role. The code edits show up in Changes, and you ship them with your next deploy. Your agent can do the file edits if you press Ask your agent to set it up. The Studios page at oh.feega.app lists each site and says Ready once the live site serves the script.</p>
<p>The first version of the script setup covers Next.js, Astro, SvelteKit and plain HTML. For other stacks you add the script line by hand.</p>`
    },
    {
      heading: 'What it needs and what it costs',
      html: `<p>CMS mode inside the editor needs no account. The extension, <code>npx feega</code> and the desktop app are free and open source under Apache-2.0, and edits go straight to your files with no model in the loop.</p>
<p>Team sites, shared drafts, Studio, roles and the GitHub connection need a signed-in team. Team is €15 per editor a month, or €12 on the annual plan, checked on 12 December 2026 on the <a href="/pricing">pricing page</a>. Only admins and developers take a paid seat. Content editors and viewers are free and unlimited, so you can invite every client. The pricing page also says that for a limited time Feega Cloud is free for every team.</p>`
    },
    {
      heading: 'Where it stops',
      html: `<p><strong>It is not a headless CMS.</strong> There is no hosted content API, no content model builder and no database of its own. Your site reads its content the way it does today, from files or from your own database.</p>
<p><strong>Links and images on a team site are not drafts yet.</strong> In the editor, change them in the code. Image edits by a client may wait for approval under the default policy.</p>
<p><strong>Structure stays with the developer.</strong> Studio edits content. Layout, components and the schema of a collection are changed in the editor, in Design mode, or in code.</p>
<p><strong>Text from code is read only.</strong> If a headline is built from a variable or a translation key, edit it where it is defined.</p>`
    }
  ],
  checked: FEATURES_CHECKED,
  howChecked: `<p>We make Feega, so read this as our own description. On 12 December 2026 we read the editor docs for CMS, data views, Markdown collections, Handoff and team roles, the pricing data the pricing page is built from, and the git history of the CMS and Studio work. We did not run every framework combination. The list of tools that Feega finds collections in, the publish policy table and the limits above are taken from the docs and code as they stand on that date. Anything not listed here, we do not claim.</p>`,
  tryIt: [
    'Install Feega in VS Code, Cursor, Windsurf or VSCodium, or run npx feega in your project folder.',
    'Open the project and switch the top bar from Design to CMS.',
    'Pick a page, change a headline in the form and press Enter. Open Changes to see the line that moved.',
    'If you have a folder of Markdown posts, pick it under Collections and open an entry.'
  ],
  mistakes: [
    { q: 'Expecting a hosted content API.', a: 'Feega writes to your files and reads your data. If you need an API that serves content to other apps, keep a headless CMS for that.' },
    { q: 'Putting a connection string in a view file.', a: 'A view holds the name of a variable such as DATABASE_URL, never its value. Use a read-only database role.' },
    { q: 'Trying to edit text that comes from a prop or a loop.', a: 'Feega marks it as set by the developer. Change it where the data is defined.' },
    { q: 'Inviting a client before the script is live.', a: 'The Studios page shows Waiting until your deploy serves the script. Deploy, then press Check again.' }
  ],
  questions: [
    { q: 'Does Feega need a database for content?', a: 'No. Pages and Markdown collections are edited in your files. A database only appears if you add a data view for rows you already have.' },
    { q: 'Can a client break the site?', a: 'A client edits only the fields you share, the editor refuses any other edit, and the publish policy can hold images and data for approval. Every published change can be undone with a revert commit.' },
    { q: 'Does it work with my framework?', a: 'Page text is edited in the markup of your source, so it follows the stacks Feega supports. Collections are found for Astro, Contentlayer, Velite, Nuxt Content and plain Markdown folders.' },
    { q: 'Is the CMS free?', a: 'CMS mode in the editor is free and needs no account. Studio, shared drafts and roles are part of Feega Cloud, free for a limited time and then €15 per editor a month, with free seats for content editors and viewers.' }
  ],
  sources: [
    FEEGA_SOURCE,
    MARKETPLACE,
    DOCS_CMS,
    DOCS_COLLECTIONS,
    DOCS_DATA_VIEWS,
    DOCS_INVITE,
    DOCS_ROLES,
    DOCS_STUDIO_POST
  ],
  readNext: ['/features/live-share', '/features/realtime-collaboration', '/alternatives/tinacms', '/alternatives/decap-cms', '/pricing', '/download']
};
