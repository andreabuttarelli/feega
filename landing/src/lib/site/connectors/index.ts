import type { Floater } from '../surface/float';
import type { LogoId } from '../surface/logos';
import type { Meta, Question } from '../surface/surface';

export const CONNECTORS_PATH = '/connectors';

export const CONNECTORS_META: Meta = {
  title: 'Connect your apps to Feega',
  description: 'Connect Notion, Slack, Linear, Google Analytics, PostHog, Figma and GitHub once for your team. Your agents search and run their tools from Feega.'
};

export const CONNECTORS_HERO = {
  heading: 'connect your tools once',
  lead: 'Link the apps your team already uses to Feega. Nobody pastes a token, and every agent on every project can use them.',
  fine: 'Sign in to connect. The rest of the editor works without an account.'
} as const;

export const CONNECTORS_FLOAT_LABEL = 'Icons of GitHub, Figma, Notion, Slack, Linear, PostHog and Google Analytics floating in space';

export const CONNECTOR_FLOATERS: readonly Floater[] = [
  { name: 'GitHub', logo: 'GitHub', x: 50, y: 46, size: 92, depth: 0 },
  { name: 'Figma', logo: 'Figma', x: 24, y: 30, size: 68, depth: 0.2 },
  { name: 'Notion', logo: 'Notion', x: 77, y: 27, size: 62, depth: 0.3 },
  { name: 'Slack', logo: 'Slack', x: 11, y: 68, size: 52, depth: 0.6 },
  { name: 'Linear', logo: 'Linear', x: 34, y: 78, size: 46, depth: 0.8 },
  { name: 'PostHog', logo: 'PostHog', x: 68, y: 74, size: 60, depth: 0.4 },
  { name: 'Google Analytics', logo: 'GoogleAnalytics', x: 90, y: 58, size: 44, depth: 0.9 }
];

export const WHERE_HEADING = 'where connectors work';

export const WHERE = [
  {
    title: 'in the agent chat',
    body: 'Press + and choose Connectors, or press the blocks icon at the bottom of the left rail. Connect an app and ask.'
  },
  {
    title: 'through MCP',
    body: 'Any agent connected to Feega reaches the same apps with two tools. One finds a tool, the other runs it and returns its data.'
  }
] as const;

export const CONNECTOR_TOOLS: readonly string[] = ['feega_find_app_tools', 'feega_run_app_tool'];

export const APPS_HEADING = 'apps you can connect';

export const APPS_LEAD = 'These come first in the Connect apps dialog. Search it for the rest.';

export type Connector = { readonly slug: string; readonly name: string; readonly logo: LogoId; readonly line: string };

export const CONNECTORS: readonly Connector[] = [
  { slug: 'notion', name: 'Notion', logo: 'Notion', line: 'Connected once for the team, used by every agent.' },
  { slug: 'slack', name: 'Slack', logo: 'Slack', line: 'Connected once for the team, used by every agent.' },
  { slug: 'linear', name: 'Linear', logo: 'Linear', line: 'Connected once for the team, used by every agent.' },
  { slug: 'googleanalytics', name: 'Google Analytics', logo: 'GoogleAnalytics', line: 'The Growth agent reads your real traffic from it.' },
  { slug: 'posthog', name: 'PostHog', logo: 'PostHog', line: 'The Growth agent asks which page loses visitors.' },
  { slug: 'figma', name: 'Figma', logo: 'Figma', line: 'Pull colours, text styles and shadows into your project.' },
  { slug: 'github', name: 'GitHub', logo: 'GitHub', line: 'One connection serves Cloud, the editor, Studio and MCP.' }
];

export const SETUP_HEADING = 'connect an app in four steps';

export const SETUP_STEPS = [
  { title: 'open Connectors', body: 'From an agent chat or the left rail. The dialog lists every app, with search and category chips.' },
  { title: 'press Connect', body: 'Feega opens the approval page of the app in your browser.' },
  { title: 'approve it', body: 'The row changes to Connected. The count at the top shows how many apps your team has.' },
  { title: 'ask your agent', body: 'It finds the right tool, runs it as your team and answers from the data.' }
] as const;

export const BRING_HEADING = 'bring your work in';

export const BRING_LEAD = 'Some connections move work into your code instead of reading from an app.';

export type Import = { readonly name: string; readonly logo: LogoId; readonly how: string; readonly doc: string };

export const BRING_IN: readonly Import[] = [
  { name: 'Figma Sites', logo: 'Figma', how: 'npx feega import copies the live site into an Astro project.', doc: '/getting-started/migrate-from-figma-sites/' },
  { name: 'Figma layers', logo: 'Figma', how: 'Copy layers in Figma, paste them on your page as code.', doc: '/editing/paste-from-figma/' },
  { name: 'Figma tokens', logo: 'Figma', how: 'Import colours, text styles and shadows, review the diff, write one change.', doc: '/tokens/import-from-figma/' },
  { name: 'Lovable', logo: 'Lovable', how: 'Sync the project to GitHub, clone it and edit it visually.', doc: '/getting-started/move-from-lovable/' }
];

export const CONNECTORS_FAQ: readonly Question[] = [
  {
    q: 'What are Feega connectors?',
    a: 'Links between your team and the apps it already uses. You connect an app once, and the agents of every project can search and run its tools.'
  },
  {
    q: 'Who can connect an app?',
    a: 'Owners, admins and developers. Other roles see the list but cannot change it.'
  },
  {
    q: 'Does every teammate have to connect?',
    a: 'No. The connection belongs to the team, so connecting once covers every project and every teammate.'
  },
  {
    q: 'How are connectors different from MCP?',
    a: 'MCP is how your agent talks to Feega. Connectors are how Feega reaches your apps. The two tools above carry a connector call through the MCP server.'
  },
  {
    q: 'Can an agent change data in another app?',
    a: 'Running an app tool is a write action on the remote server, and it needs the member role.'
  },
  {
    q: 'What if no app is connected?',
    a: 'The agent asks you to connect one from Connectors. For example, the Growth agent needs analytics before it can answer.'
  }
];

export const CONNECTORS_CTA = {
  heading: 'give your agents your apps',
  text: 'Connect once for the team. Every agent on every project can use it.'
} as const;
