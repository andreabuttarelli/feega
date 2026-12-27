import { ALTERNATIVES, ALTERNATIVES_INDEX, ALTERNATIVES_PATH, alternativePath } from '../alternatives';
import { AGENCIES_PATH } from '../agencies';
import { AGENTS_PATH } from '../agents';
import { CONNECTORS_PATH } from '../connectors';
import { HEADLESS_PATH } from '../headless';
import { DOWNLOAD_PATH } from '../links';
import { MCP_PATH } from '../mcp';
import { USER_TEST_PATH } from '../tools';
import { VISUAL_EDITOR_PATH } from '../visual-editor';
import { topicPath, type Hub } from './topic';
import { TEMPLATE_TITLES } from '../templates';
import { REACT } from './for/react';
import { NEXTJS } from './for/nextjs';
import { SVELTEKIT } from './for/sveltekit';
import { VUE } from './for/vue';
import { TAILWIND } from './for/tailwind';
import { VSCODE } from './integrations/vscode';
import { CURSOR } from './integrations/cursor';
import { WINDSURF } from './integrations/windsurf';
import { VSCODIUM } from './integrations/vscodium';
import { CMS } from './features/cms';
import { BEST_ASTRO } from './best/astro';
import { BEST_NEXTJS } from './best/nextjs';
import { BEST_SVELTEKIT } from './best/sveltekit';
import { BEST_NUXT } from './best/nuxt';
import { LIVE_SHARE } from './features/live-share';
import { COLLABORATION } from './features/collaboration';
import { SHARED_COMPONENTS } from './features/shared-components';

export const FOR_HUB: Hub = {
  path: '/for',
  title: 'Visual editing for React, Vue, Nuxt and more | Feega',
  description: 'How Feega maps a click to your source in each framework, what it writes back (Tailwind, CSS modules or <style>) and where it stops.',
  heading: 'Feega for your framework',
  menuLabel: 'frameworks',
  intro: 'One page per stack, covering how a click on the page finds the line in your code and what Feega writes there or leaves alone.',
  body: [
    'Feega works on the source, so the question for each stack is how a click on the page finds the file that drew it. In development only, Feega tags each element with the file, line and column it came from. These pages explain how that happens in React with Vite, in Next.js, in SvelteKit and in Vue and Nuxt, and where a stack needs its own handling.',
    'The second question is what gets written back. In a Tailwind project it is the matching utility class, and at a smaller preview width it changes the class that applies at that width. Without Tailwind it is a CSS module next to the component in React and Next.js, or a rule in the style block in Svelte and Vue. The Tailwind page covers the class rules on their own.',
    'Every page also says where Feega stops. Class names built by an expression such as cn() or clsx(), and text that comes from data rather than markup, are not written: Feega says why and points at the line.'
  ],
  topics: { react: REACT, nextjs: NEXTJS, sveltekit: SVELTEKIT, vue: VUE, tailwind: TAILWIND }
};

export const INTEGRATIONS_HUB: Hub = {
  path: '/integrations',
  title: 'Feega in VS Code, Cursor, Windsurf and VSCodium | Feega',
  description: 'Install Feega in the editor you already use. Where to get it, the commands and settings, and how it sits next to AI agents in each editor.',
  heading: 'Feega in your editor',
  menuLabel: 'editors',
  intro: 'Feega is one extension built on the VS Code extension API, so it runs in VS Code and in the editors built on it. Each page covers install, first run and the details that differ.',
  body: [
    'The same editor runs in VS Code, Cursor, Windsurf and VSCodium on macOS, Windows and Linux. What changes from one to the next is where you install it: VS Code reads the Visual Studio Marketplace, while Cursor, Windsurf and VSCodium read Open VSX, where Feega is published too.',
    'These pages are about the editor around Feega rather than the framework under it: the install step, the first run, the commands and settings, and how Feega sits next to the AI agent that editor ships with. An agent is good at work that needs reading, such as wiring a form. A prompt is a slow way to move a button eight pixels, and a click in the running app is not.',
    'If you use none of these editors, npx feega in the app folder opens the same editor in your browser, and the desktop app runs it on its own.'
  ],
  topics: { vscode: VSCODE, cursor: CURSOR, windsurf: WINDSURF, vscodium: VSCODIUM }
};

export const FEATURES_HUB: Hub = {
  path: '/features',
  title: 'Feega features: CMS, live share, shared components | Feega',
  description: 'Four parts of the Feega editor beyond visual editing: a git-based CMS, live links, real-time teamwork, and seeing where a shared component is used.',
  heading: 'What Feega does besides visual editing',
  menuLabel: 'features',
  intro: 'The editor changes how a page looks. These four features cover everything around that: the words, the people, the link you send and the reach of an edit.',
  body: [
    'The CMS page covers the second mode of the editor. Pages, Markdown collections and views of your data sit in a list, each one edited as a form next to the live page, and clients get the same screen in Studio. Nothing is stored outside your repository.',
    'The live share page is about getting your running app in front of someone else. You press a button, send a link, and a relay passes the traffic to the machine you work on. It says who can join, what is refused, how many people fit and what a remote agent may do.',
    'The collaboration page picks up once people are inside. It describes presence, the lock on an element, the roles, comments and review rounds, and why every change ends up as an ordinary diff.',
    'The shared components page is about the moment before an edit. Select a component and a label says how many places and files use it, so you know what a change will touch. If only one usage should change, Detach copies the component and points that usage at the copy.',
    'Each page names its limits and what it costs, with a date on every price. Where another tool is the better fit, the alternatives section says so.'
  ],
  topics: { 'git-based-cms': CMS, 'live-share': LIVE_SHARE, 'realtime-collaboration': COLLABORATION, 'shared-components': SHARED_COMPONENTS },
  more: [
    { href: VISUAL_EDITOR_PATH, label: 'visual editor' },
    { href: AGENTS_PATH, label: 'agents' },
    { href: CONNECTORS_PATH, label: 'connectors' },
    { href: MCP_PATH, label: 'mcp' },
    { href: AGENCIES_PATH, label: 'agencies' },
    { href: HEADLESS_PATH, label: 'headless commerce' },
    { href: USER_TEST_PATH, label: 'ai user test' }
  ]
};

export const BEST_HUB: Hub = {
  path: '/best',
  title: 'Best CMS for Astro, Next.js, SvelteKit and Nuxt | Feega',
  description: 'Which CMS fits your framework in 2026? One ranked page each for Astro, Next.js, SvelteKit and Nuxt, with prices, limits and sources, dated.',
  heading: 'Best CMS by framework',
  menuLabel: 'best cms',
  intro: 'Four frameworks, four ranked lists. Each page states its rule, shows the price and the drawback of every option and says which parts we could not confirm.',
  body: [
    'A CMS list is only as honest as its ranking rule, so every page opens with ours. We make Feega, and it appears in all four lists, first where its rule fits the framework and lower where another tool does the job better.',
    'We picked these four because Feega reads content for them: Astro collections, Next.js with MDX folders and Contentlayer or Velite, SvelteKit with markdown routes, and Nuxt Content. React with Vite and Vue without Nuxt are left out, since Feega finds only plain folders there and the comparison would stretch past what we checked.',
    'The alternatives come from each vendor\'s own pricing and documentation pages, read on the date at the top. Where a page did not name the framework or showed no price, the entry says so, and we did not fill the gap.'
  ],
  topics: { 'cms-for-astro': BEST_ASTRO, 'cms-for-nextjs': BEST_NEXTJS, 'cms-for-sveltekit': BEST_SVELTEKIT, 'cms-for-nuxt': BEST_NUXT }
};

export const HUBS: readonly Hub[] = [FOR_HUB, INTEGRATIONS_HUB, FEATURES_HUB, BEST_HUB];

const FIXED_LABELS: Readonly<Record<string, string>> = {
  '/': 'Feega home',
  [DOWNLOAD_PATH]: 'Download Feega',
  '/pricing': 'Pricing',
  '/changelog': 'Changelog',
  [ALTERNATIVES_PATH]: ALTERNATIVES_INDEX.heading
};

const LABELS: Readonly<Record<string, string>> = {
  ...FIXED_LABELS,
  ...TEMPLATE_TITLES,
  ...Object.fromEntries(HUBS.map((h) => [h.path, h.heading])),
  ...Object.fromEntries(HUBS.flatMap((h) => Object.entries(h.topics).map(([slug, t]) => [topicPath(h, slug), t.heading]))),
  ...Object.fromEntries(Object.entries(ALTERNATIVES).map(([slug, a]) => [alternativePath(slug), a.heading]))
};

export const linkLabel = (path: string): string | undefined => LABELS[path];

export const hubOf = (path: string): Hub | undefined => HUBS.find((h) => h.path === path);
