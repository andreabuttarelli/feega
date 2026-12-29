import { FAQ } from './home';
import { DOWNLOAD_META, HOME_META, PLUGINS_META, PRICING_META } from './seo';
import { ICONS_PATH, PLUGINS, PLUGINS_PATH, pluginPage, pluginPath } from './plugins/plugins';
import { COFFEE_URL, DOWNLOAD_PATH, EDITORS, EXTENSION_PUBLISHED, GITHUB_URL, SITE_URL } from './links';
import { PRICING_PATH, SITE_PATHS } from './paths';
import { SLOP_META, SLOP_PATH, TOOLS_META, TOOLS_PATH } from './tools';
import { USER_TEST_META, USER_TEST_PATH } from './tools/user-test';
import { AGENCIES_META, AGENCIES_PATH } from './agencies';
import { HEADLESS_META, HEADLESS_PATH } from './headless';
import { FIGMA_SITES_META, FIGMA_SITES_PATH } from './figma-sites';
import { AGENTS_META, AGENTS_PATH } from './agents';
import { CONNECTORS_META, CONNECTORS_PATH } from './connectors';
import { MCP_META, MCP_PATH } from './mcp';
import { VISUAL_EDITOR_PATH } from './visual-editor';
import { CLAUDE_CODE_COMMAND, MCP_CLIENT_CONFIG, MCP_URL, PLUGIN_INSTALL_COMMAND, PLUGIN_MARKETPLACE_COMMAND, claudeConnectorLink } from '../../../../packages/connect/src/connect';
import { LEGAL_DOCS } from './legal';
import { ALTERNATIVES, ALTERNATIVES_INDEX, ALTERNATIVES_PATH, alternativePath } from './alternatives';
import { plainText } from './text';
import type { Crumb } from './structured-data';
import { HUBS } from './topics';
import { TEMPLATE_PATHS, TEMPLATE_TITLES } from './templates';
import { TEMPLATES } from './templates/library';
import { CATEGORY_COPY, COLLECTION_COPY, FRAMEWORK_COPY } from './templates/copy';
import { CATEGORY_SLUGS, COLLECTION_HUBS, HUB_FRAMEWORKS, NOINDEX_IDS, TEMPLATES_PATH, categoryPath, collectionPath, frameworkPath, templateHref } from './templates/paths';
import type { Category } from './templates/template';
import { topicPath } from './topics/topic';
import { priceCopyAny } from '../../../../packages/pricing/src/prices';
import { Currency } from '../../../../packages/pricing/src/currency';
import { bandsCopy } from './pricing/bands';
import { cloudCards } from './pricing/plan';

const PRICE = priceCopyAny();
const CLOUD_COPY = cloudCards(Currency.Eur).map((card) => `${card.name} ${card.price} a month`).join(', ');
const BANDS_COPY = bandsCopy(Object.values(Currency));

const SUMMARY = `Feega is a free, open-source (Apache-2.0) tool to design in your codebase: click any element of your running app, edit it like in Figma, and the change is written to your code. Bring your own agent, no credits, with diffs and undo. React, Next.js, SvelteKit, Vue, Nuxt, React Router, Astro and Vite, with Tailwind or plain CSS. Runs as a VS Code extension, or from any terminal with npx feega. Feega Cloud plans add AI credits and projects that run in the cloud. Live share and collaboration are part of Feega Teams, from ${PRICE.monthly} per editor a month, with content editors and viewers free.`;

const SURFACES = [
  '- VS Code extension: the same editor inside VS Code, and inside VS Code-based editors Cursor, Windsurf and VSCodium. VS Code installs from the Visual Studio Marketplace; Cursor, Windsurf and VSCodium install from Open VSX. macOS, Windows and Linux.',
  '- Terminal: `npx feega` in the app folder opens the same editor in your browser, no IDE needed. It finds the app, starts its dev server and opens the editor.',
  '- Desktop app: macOS, Windows (beta) and Linux, at https://www.feega.app/download. A standalone app, one tab per folder, no editor needed. It updates itself. The macOS build is signed and notarized.',
  `- Feega Cloud: ${CLOUD_COPY}. Each plan is one subscription for AI credits and projects that run in the cloud.`,
  `- Feega Teams: from ${PRICE.monthly} per editor a month, viewers free and unlimited. Feega Teams is graduated by editor count: ${BANDS_COPY}. It starts with a 7-day free trial. It adds Live links from your computer, real-time collaboration, comments, collaborators-only links, team members and roles, GitHub sync, sections and templates, and all Teams templates. Early users: code EARLY, 40% off forever, until 3 March 2027.`
].join('\n');

const LIVE_SHARE = [
  '- Share the app you are editing with a link: teammates open it in the browser, with nothing to install.',
  '- People who open the link are viewers by default. The host makes a signed-in person an editor; guests always stay viewers. Viewers are free and unlimited.',
  '- Starting a live link and editing together are part of Feega Teams, with a seat for every editor who shares.',
  '- A teammate\'s edit lands in the host\'s source files as a diff in Changes, which the host can review and undo.'
].join('\n');

const SET_UP = [
  'Do the step for the client you run. The user signs in through OAuth in the browser the first time the agent uses Feega. There is no token to create or paste, so never ask for one.',
  `- Claude Code, one command: \`${CLAUDE_CODE_COMMAND}\``,
  `- Claude Code plugin: run \`${PLUGIN_MARKETPLACE_COMMAND}\` then \`${PLUGIN_INSTALL_COMMAND}\``,
  `- Claude.ai and the Claude apps: open ${claudeConnectorLink()} and confirm. Or go to Settings, Connectors, Add custom connector, and enter ${MCP_URL}`,
  `- Any other MCP client that supports remote HTTP servers: add this server.\n\n\`\`\`json\n${MCP_CLIENT_CONFIG}\n\`\`\``,
  '- The local visual editor: run `npx feega` in the app folder. It finds the app, starts its dev server and opens the editor in the browser.'
].join('\n');

const HOW_IT_WORKS = [
  '- Run "Feega: Open from current workspace" in the command palette, or `npx feega` in the app folder. Feega starts your dev server and opens the app beside your code.',
  '- In development only, Feega tags each element with the file, line and column it came from, so a click on the page lands on a line of source.',
  '- Edit text, spacing, size, layout, colour, radius, shadows and typography in the right bar, at full, desktop, tablet or phone width.',
  '- Every edit is a file change you can review in Changes and undo. Hand edits send nothing to a model, and the editor works without an account (sign in to unlock sync and sharing). Flows, personas and agent teams run on your own agent over MCP, with no credits.'
].join('\n');

const WRITES = [
  '- Tailwind projects: the matching utility class in the element\'s class or className, or your own theme token when one matches. At a smaller preview width it changes the class that applies at that width, so md:p-8 stays md: and p-4 stays the base.',
  '- Svelte and Vue without Tailwind: a rule in the component\'s <style> block.',
  '- React and Next.js without Tailwind: a rule in a CSS module next to the component, imported if it was not.',
  '- Nuxt, React Router, Astro and Vite: tested with select, text, style and structure edits. Astro and Nuxt need Feega to start the dev server. Without a framework, Vite edits land in index.html.',
  '- Not supported: Angular, plain static HTML without Vite, Create React App.',
  '- Not written: class names built by an expression (cn(), clsx(), template strings), and text that comes from data rather than markup. Feega says why and points at the line.'
].join('\n');

const INSTALL_LINES = EXTENSION_PUBLISHED
  ? EDITORS.map((e) => `- [${e.label}](${e.installUrl})`)
  : [`- Not published yet. Follow on [GitHub](${GITHUB_URL}) or [support with a coffee](${COFFEE_URL}).`];

export const PAGE_TITLES: Record<string, string> = {
  '/': HOME_META.title,
  [VISUAL_EDITOR_PATH]: HOME_META.title,
  [PRICING_PATH]: PRICING_META.title,
  [DOWNLOAD_PATH]: DOWNLOAD_META.title,
  [AGENCIES_PATH]: AGENCIES_META.title,
  [HEADLESS_PATH]: HEADLESS_META.title,
  [FIGMA_SITES_PATH]: FIGMA_SITES_META.title,
  [AGENTS_PATH]: AGENTS_META.title,
  [CONNECTORS_PATH]: CONNECTORS_META.title,
  [MCP_PATH]: MCP_META.title,
  [PLUGINS_PATH]: PLUGINS_META.title,
  [ICONS_PATH]: 'Icon and logo plugins',
  [TOOLS_PATH]: TOOLS_META.title,
  [SLOP_PATH]: SLOP_META.title,
  [USER_TEST_PATH]: USER_TEST_META.title,
  ...Object.fromEntries(PLUGINS.filter((p) => pluginPage(p.id)).map((p) => [pluginPath(p.id), `${p.name} plugin`])),
  '/changelog': 'Changelog',
  [ALTERNATIVES_PATH]: ALTERNATIVES_INDEX.title,
  ...TEMPLATE_TITLES,
  ...Object.fromEntries(HUBS.map((h) => [h.path, h.title])),
  ...Object.fromEntries(HUBS.flatMap((h) => Object.entries(h.topics).map(([slug, t]) => [topicPath(h, slug), t.title]))),
  ...Object.fromEntries(Object.entries(ALTERNATIVES).map(([slug, a]) => [alternativePath(slug), a.title])),
  ...Object.fromEntries(Object.entries(LEGAL_DOCS).map(([slug, d]) => [`/${slug}`, d.title]))
};

export const pageTitle = (path: string): string | undefined => PAGE_TITLES[path];

const prefixesOf = (path: string) => path.split('/').filter(Boolean).map((_, i, parts) => `/${parts.slice(0, i + 1).join('/')}`);

export const trailOf = (path: string): Crumb[] => prefixesOf(path).flatMap((p) => (PAGE_TITLES[p] ? [{ name: PAGE_TITLES[p], path: p }] : []));

const OTHER_PATHS = SITE_PATHS.filter((p) => !TEMPLATE_PATHS.includes(p));

const TEMPLATES_SUMMARY = `${TEMPLATES.length} free website sections, UI components and app screens, each in Svelte, React, Vue, Astro and HTML with --feega-* tokens, light and dark.`;

const templatesIndex = () =>
  [
    `- [${TEMPLATE_TITLES[TEMPLATES_PATH]}](${SITE_URL}${TEMPLATES_PATH}): ${TEMPLATES_SUMMARY}`,
    ...(Object.keys(CATEGORY_SLUGS) as Category[]).map((c) => `- [${CATEGORY_COPY[c].heading}](${SITE_URL}${categoryPath(c)}): ${CATEGORY_COPY[c].lead}`),
    ...HUB_FRAMEWORKS.map((f) => `- [${FRAMEWORK_COPY[f].heading}](${SITE_URL}${frameworkPath(f)}): ${FRAMEWORK_COPY[f].lead}`),
    ...COLLECTION_HUBS.map((c) => `- [${COLLECTION_COPY[c].heading}](${SITE_URL}${collectionPath(c)}): ${COLLECTION_COPY[c].lead}`)
  ].join('\n');

const templatesList = () =>
  TEMPLATES.filter((t) => !NOINDEX_IDS.includes(t.id))
    .map((t) => `- [${t.name}](${SITE_URL}${templateHref(t)}): ${t.description}`)
    .join('\n');

const link = (path: string) => `- [${PAGE_TITLES[path]}](${SITE_URL}${path === '/' ? '' : path})`;

export const llmsTxt = () =>
  [
    '# Feega',
    `> ${SUMMARY}`,
    '## Set up Feega for your agent',
    SET_UP,
    '## Where it runs',
    SURFACES,
    '## Live share and collaboration',
    LIVE_SHARE,
    '## How it works',
    HOW_IT_WORKS,
    '## What it writes to your code',
    WRITES,
    '## Templates',
    templatesIndex(),
    templatesList(),
    '## Pages',
    OTHER_PATHS.map(link).join('\n'),
    '## Install',
    INSTALL_LINES.join('\n'),
    '## Source',
    `- [GitHub](${GITHUB_URL}): source code and README`,
    `- [Docs](https://docs.feega.app): setup and reference`,
    `- [Docs for LLMs](https://docs.feega.app/llms.txt): every docs page, also as one file at https://docs.feega.app/llms-full.txt`,
    `- [Full text](${SITE_URL}/llms-full.txt): this file with the complete FAQ`,
    '## Contact',
    '- hi@feega.app for general questions, support@feega.app for help'
  ].join('\n\n') + '\n';

export const llmsFullTxt = () =>
  [
    '# Feega',
    `> ${SUMMARY}`,
    '## Set up Feega for your agent',
    SET_UP,
    '## Where it runs',
    SURFACES,
    '## Live share and collaboration',
    LIVE_SHARE,
    '## How it works',
    HOW_IT_WORKS,
    '## What it writes to your code',
    WRITES,
    ...HUBS.flatMap((h) => [`## ${h.heading}`, Object.entries(h.topics).map(([slug, t]) => `### ${t.heading}\n${t.short}\n${SITE_URL}${topicPath(h, slug)}`).join('\n\n')]),
    '## FAQ',
    FAQ.map((f) => `### ${f.q}\n${plainText(f.a)}`).join('\n\n'),
    '## Templates',
    templatesIndex(),
    '### All templates',
    templatesList(),
    '## Pages',
    OTHER_PATHS.map(link).join('\n')
  ].join('\n\n') + '\n';
