import { PixelIcon } from '../alternatives/pixel';

export const FIGMA_SITES_PATH = '/figma-sites';

export const IMPORT_SHIPPED = true;

export const FIGMA_SITES_META = {
  title: 'Move your Figma Sites site to real code',
  description: 'Figma Sites ends Feb 1, 2027 and has no code export. Open your own code in Feega, bring your Figma colours, text styles and shadows, and keep designing visually. Free.'
} as const;

export const FIGMA_SITES_HERO = {
  heading: 'your Figma site, as real code',
  lead: 'Figma Sites projects are shutting down and Figma offers no code export. Open your own code in Feega, bring your colours, text styles and shadows from Figma, and keep designing visually.'
} as const;

export const FIGMA_SITES_FINE = 'Free and open source. Runs on your machine. No sign-up.';

export const FIGMA_SITES_COMPARE = {
  original: 'in Figma',
  imported: 'in your code',
  alt: 'A portfolio home page in Figma and in code'
} as const;

export const FIGMA_SITES_STEPS = [
  { icon: PixelIcon.Cursor, title: 'open your code in Feega' },
  { icon: PixelIcon.Stack, title: 'bring colours and type from Figma' },
  { icon: PixelIcon.Editing, title: 'paste layers, edit visually' }
] as const;

export const FIGMA_SITES_ROUTES = ['/', '/work', '/work/thrive-global-for-applications', '/work/15five-1-on-1s', '/about'] as const;

export const FIGMA_SITES_KEPT = { heading: 'what comes with you' } as const;

export const FIGMA_SITES_REASONS = [
  { id: 'pages', title: 'every page is a file', body: 'Each page is a file at its route, so every link keeps working.' },
  { id: 'responsive', title: 'responsive, as designed', body: 'Design desktop, tablet and phone layouts with their breakpoints.' },
  { id: 'edit', title: 'click to edit', body: 'Select any text or image in Feega and the change is written to the file.' },
  { id: 'motion', title: 'motion in code', body: 'Entrances, easing and timing live in the page they belong to.' },
  { id: 'agents', title: 'your agent alongside', body: 'Claude Code, Codex, Cursor or VS Code work on the same files.' },
  { id: 'deploy', title: 'deploy anywhere', body: 'A normal project. Host it on Vercel, Netlify or Cloudflare.' }
] as const;

export const FIGMA_SITES_FAQ = [
  {
    q: 'When does Figma Sites end?',
    a: 'Figma says the Figma Sites beta ends on Feb 1, 2027. See Publish, update, or unpublish a site in the Figma Help Center.'
  },
  {
    q: 'Can I export code from Figma Sites?',
    a: 'Not from Figma. It has no code export. Feega works on your own code, so rebuild the site as code and keep designing in Feega.'
  },
  {
    q: 'What can I bring from Figma?',
    a: 'Colours, text styles and shadows, and layers pasted from Figma as code.'
  },
  {
    q: 'How do I edit visually?',
    a: 'Select any text or image on your running page in Feega and the change is written to the file.'
  },
  {
    q: 'What about a CMS?',
    a: 'Content lives as text in your files. If you need editors without code, Feega Studio lets them edit the live site and commits to your repo.'
  },
  {
    q: 'Where do I host it?',
    a: 'Anywhere that serves your framework, such as Vercel, Netlify or Cloudflare. The project has no Figma dependency.'
  },
  {
    q: 'How much does Feega cost?',
    a: 'The editor is free and open source.'
  }
] as const;

export const FIGMA_SITES_CTA = {
  heading: 'move it before it goes',
  text: 'Download Feega and open your code.'
} as const;
