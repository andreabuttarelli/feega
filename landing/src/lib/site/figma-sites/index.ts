import { PixelIcon } from '../alternatives/pixel';

export const FIGMA_SITES_PATH = '/figma-sites';

export const IMPORT_SHIPPED = true;

export const IMPORT_COMMAND = 'npx feega import';

export const FIGMA_SITES_META = {
  title: 'Import your Figma Sites site as real code',
  description: 'Figma Sites ends Feb 1, 2027 and has no code export. Feega imports every page, animations included, as an Astro project on your machine. Free.'
} as const;

export const FIGMA_SITES_HERO = {
  heading: 'your Figma site, as real code',
  lead: 'Figma Sites projects are shutting down and Figma offers no code export. Feega imports the whole site to real code on your machine. Every page, animations included, near identical.'
} as const;

export const FIGMA_SITES_HOME_HINT = 'or use migrate from Figma Sites in the Feega home';

export const FIGMA_SITES_DEV = 'developer? run it from the terminal';

export const FIGMA_SITES_FINE = 'Free and open source. Runs on your machine. No sign-up.';

export const FIGMA_SITES_COMPARE = {
  original: 'on Figma Sites',
  imported: 'imported as code',
  alt: 'A portfolio home page, before and after the import'
} as const;

export const FIGMA_SITES_STEPS = [
  { icon: PixelIcon.Cursor, title: 'point it at your site' },
  { icon: PixelIcon.Stack, title: 'get an astro project' },
  { icon: PixelIcon.Editing, title: 'keep designing in code' }
] as const;

export const FIGMA_SITES_KEPT = {
  heading: 'what comes with you',
  items: [
    { icon: PixelIcon.Screens, label: 'every page and its address' },
    { icon: PixelIcon.Templates, label: 'layout, type and colors' },
    { icon: PixelIcon.Gauge, label: 'animations and interactions' },
    { icon: PixelIcon.BrandLogos, label: 'images and fonts' },
    { icon: PixelIcon.Components, label: 'your content as text' },
    { icon: PixelIcon.Plugin, label: 'an astro project, deploy anywhere' }
  ]
} as const;

export const FIGMA_SITES_FAQ = [
  {
    q: 'When does Figma Sites end?',
    a: 'Figma says the Figma Sites beta ends on Feb 1, 2027. See Publish, update, or unpublish a site in the Figma Help Center. Import before then.'
  },
  {
    q: 'Can I export code from Figma Sites?',
    a: 'Not from Figma. It has no code export. Feega reads your published site and rebuilds it as code.'
  },
  {
    q: 'What is kept?',
    a: 'Every page, the layout, type, colors, images and the animations. The result is near identical to the live site.'
  },
  {
    q: 'Are animations imported?',
    a: 'Yes. Animations come over with the page they belong to, so the site moves the way it did.'
  },
  {
    q: 'What about a CMS?',
    a: 'Content is imported as text in your files. If you need editors without code, Feega Studio lets them edit the live site and commits to your repo.'
  },
  {
    q: 'Where do I host it after the import?',
    a: 'Anywhere that serves Astro, such as Vercel, Netlify or Cloudflare. The project has no Figma dependency.'
  },
  {
    q: 'How much does the import cost?',
    a: 'Nothing. It is free and open source.'
  },
  {
    q: 'How do I run it?',
    a: 'Run npx feega import in your terminal, or choose migrate from Figma Sites in the Feega home.'
  }
] as const;

export const FIGMA_SITES_CTA = {
  heading: 'move it before it goes',
  text: 'Download Feega and choose migrate from Figma Sites in the home.'
} as const;
