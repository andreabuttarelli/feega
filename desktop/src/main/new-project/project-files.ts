import { Stack } from '../../../../cli/lib/scaffold/stacks';
import type { Files } from '../../../../cli/lib/init';
import type { Look } from '../../../../packages/home-ui/src/new-project/model';

const SHARE_IMAGE = 'og.svg';
const SHARE_SIZE = { width: 1200, height: 630 };

const attribute = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const descriptionOf = (look: Look) => (look.lede || look.headline).trim();

const headTags = (look: Look) => `    <meta name="description" content="${attribute(descriptionOf(look))}" />\n    <meta property="og:image" content="/${SHARE_IMAGE}" />\n`;

const insertBeforeHead = (source: string, look: Look) => source.replace(/(\s*)<\/head>/, (_, space) => `\n${headTags(look)}${space.replace(/\n+/, '')}</head>`);

const SPLIT_HEAD: Partial<Record<Stack, string>> = {
  [Stack.ReactVite]: 'index.html',
  [Stack.VueVite]: 'index.html',
  [Stack.SvelteKit]: 'src/app.html',
  [Stack.Astro]: 'src/pages/index.astro'
};

const NEXT_LAYOUT = 'app/layout.tsx';

const withHead = (stack: Stack, look: Look, files: Files): Files => {
  const file = SPLIT_HEAD[stack];
  if (file && files[file] !== undefined) {
    return { [file]: insertBeforeHead(files[file], look) };
  }
  if (stack === Stack.Next && files[NEXT_LAYOUT] !== undefined) {
    const extended = (_: string, title: string) => `{ title: ${title}, description: ${JSON.stringify(descriptionOf(look))}, openGraph: { images: ['/${SHARE_IMAGE}'] } }`;

    return { [NEXT_LAYOUT]: files[NEXT_LAYOUT].replace(/\{ title: ('[^']*') \}/, extended) };
  }

  return {};
};

const shareImage = (look: Look) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_SIZE.width}" height="${SHARE_SIZE.height}" viewBox="0 0 ${SHARE_SIZE.width} ${SHARE_SIZE.height}">\n  <rect width="100%" height="100%" fill="${look.palette.page}" />\n  <text x="80" y="340" font-family="${look.display}, serif" font-size="88" fill="${look.palette.ink}">${attribute(look.headline)}</text>\n</svg>\n`;

const colourLine = ([name, value]: [string, string]) => `- ${name}: ${value}`;

const designRules = (look: Look) =>
  [
    `# Design: ${look.name}`,
    look.mood,
    '## Colour',
    ...Object.entries(look.palette).map(colourLine),
    '## Type',
    `- Display: ${look.display}, weight ${look.displayWeight}`,
    `- Body: ${look.body}`,
    `- Corner radius: ${look.radius}px`,
    '## Rules',
    '- Colour, font and radius come from the CSS custom properties of the global stylesheet, never a literal value.',
    '- Every page works on a desktop window and on a phone width.'
  ].join('\n');

const agentRules = (look: Look) =>
  [
    '# How agents work here',
    `- The design system "${look.name}" lives in DESIGN.md and in the global stylesheet. Read it before editing a page.`,
    '- Build small components; keep each page readable at a glance.',
    '- After a change, check the page on a desktop window and a phone width.'
  ].join('\n');

const glossary = (look: Look) => ['# Domain glossary', `- ${look.brand}: the product this project is for.`, ...look.items.map((item) => `- ${item.title}: ${item.line}`)].join('\n');

const lessons = () => ['# Lessons', 'A lesson is the signal that lets you recognise a failure and the move that solves it. Add one when an incident is paid for.'].join('\n');

const llms = (look: Look) => `# ${look.brand}\n\n> ${descriptionOf(look)}\n`;

const ROBOTS = 'User-agent: *\nAllow: /\n';

const SITEMAP = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>/</loc></url>\n</urlset>\n';

const publicDir = (stack: Stack) => (stack === Stack.SvelteKit ? 'static' : 'public');

export const projectFiles = (stack: Stack, look: Look, files: Files): Files => {
  const web = publicDir(stack);

  return {
    ...withHead(stack, look, files),
    'AGENTS.md': `${agentRules(look)}\n`,
    'DESIGN.md': `${designRules(look)}\n`,
    'LESSONS.md': `${lessons()}\n`,
    'CONTEXT.md': `${glossary(look)}\n`,
    [`${web}/llms.txt`]: llms(look),
    [`${web}/robots.txt`]: ROBOTS,
    [`${web}/sitemap.xml`]: SITEMAP,
    [`${web}/${SHARE_IMAGE}`]: shareImage(look)
  };
};
