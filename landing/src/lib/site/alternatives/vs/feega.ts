import type { Source } from '../alternative';
import { cite } from '../extras/sources';

export type Aspect = 'what' | 'where' | 'price' | 'openSource' | 'frameworks' | 'writes' | 'ai' | 'collab';

const WHAT_IS: Source = { label: 'Feega docs: what is Feega', href: 'https://docs.feega.app/getting-started/what-is-feega/' };
const INSTALL: Source = { label: 'Feega docs: install', href: 'https://docs.feega.app/getting-started/install/' };
const CLOUD: Source = { label: 'Feega docs: Feega Cloud', href: 'https://docs.feega.app/more/feega-cloud/' };
const FRAMEWORKS: Source = { label: 'Feega docs: supported frameworks', href: 'https://docs.feega.app/frameworks/supported-frameworks/' };
const MCP: Source = { label: 'Feega docs: connect your agent via MCP', href: 'https://docs.feega.app/more/connect-your-agent-via-mcp/' };
const TEAM: Source = { label: 'Feega docs: agent team', href: 'https://docs.feega.app/more/agent-team/' };
const PERSONAS: Source = { label: 'Feega docs: personas', href: 'https://docs.feega.app/editing/test-with-agents/' };
const FLOWS: Source = { label: 'Feega docs: flows and review', href: 'https://docs.feega.app/editing/flows-and-review/' };
const LIVE: Source = { label: 'Feega docs: collaborate live', href: 'https://docs.feega.app/editing/collaborate-live/' };
const MODES: Source = { label: 'Feega docs: editor modes', href: 'https://docs.feega.app/editing/editor-modes/' };

export const FEEGA_SOURCES: readonly Source[] = [WHAT_IS, INSTALL, CLOUD, FRAMEWORKS, MCP, TEAM, PERSONAS, FLOWS, LIVE, MODES];

export const FEEGA_ROWS: Readonly<Record<Aspect, string>> = {
  what: `Click an element in your running app and edit it; the change is written to your source as a diff (${cite(WHAT_IS)})`,
  where: `VS Code, Cursor, Windsurf or VSCodium, <code>npx feega</code>, or the desktop app (${cite(INSTALL)})`,
  price: `The editor is free. Feega Cloud is from €20 a month for the whole team, with live links, real-time collaboration and unlimited editors (${cite(CLOUD)})`,
  openSource: `Yes, Apache-2.0 (${cite(WHAT_IS)})`,
  frameworks: `SvelteKit, React with Vite, Next.js, Vue, Nuxt, React Router 7, Astro and Vite. Not Angular or Create React App (${cite(FRAMEWORKS)})`,
  writes: `Yes, as Tailwind classes or rules in your CSS, in the file you already have (${cite(WHAT_IS)})`,
  ai: `No model of its own and no credits. Flows, personas and an agent team run on your own coding agent over MCP (${cite(MCP)}, ${cite(TEAM)})`,
  collab: `Live links for real-time editing, and a CMS mode for content editors (${cite(LIVE)}, ${cite(MODES)})`
};
