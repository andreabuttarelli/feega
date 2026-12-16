import { APP_URL } from '../links';

export const FIGMA_SITES_PATH = '/figma-sites';

export const IMPORT_SHIPPED = false;

export const IMPORT_COMMAND = 'npx feega import';

export const NOTIFY_ENDPOINT = `${APP_URL}/api/v1/updates/subscribe`;

export const CONTACT_EMAIL = 'hi@feega.app';

export const FIGMA_SITES_META = {
  title: 'Import your Figma Sites site as real code',
  description: 'Figma Sites ends Feb 1, 2027 and has no code export. Feega imports every page, animations included, as an Astro project on your machine. Free.'
} as const;

export const FIGMA_SITES_HERO = {
  heading: 'your figma site, as real code',
  lead: 'Figma Sites beta ends on Feb 1, 2027, and Figma offers no code export. Feega imports the whole site as an Astro project on your machine. Every page, animations included, pixel identical.'
} as const;

export const FIGMA_SITES_STEPS = [
  {
    title: 'point it at your site',
    body: 'Give Feega the address of your published figma.site. It reads every page, not just the home.'
  },
  {
    title: 'get an astro project',
    body: 'Pages, styles, images and animations land as files on your machine. It looks the same as the live site.'
  },
  {
    title: 'keep designing in code',
    body: 'Open it in Feega and change anything by clicking it. The edit is written to the file. No Figma needed.'
  }
] as const;

export const FIGMA_SITES_KEPT = {
  heading: 'what comes with you',
  items: ['Every page and its address', 'Layout, type and colors, pixel identical', 'Animations and interactions', 'Images and fonts', 'A normal Astro project you can deploy anywhere']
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
    a: 'Every page, the layout, type, colors, images and the animations. The result matches the live site pixel for pixel.'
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
    a: 'Nothing. The import is free.'
  },
  {
    q: 'When can I run it?',
    a: 'Leave your email and we write once, when the command is out.'
  }
] as const;

export const FIGMA_SITES_CTA = {
  heading: 'get it the day it ships',
  waiting: 'Leave your email. One message, when the import is ready.',
  ready: 'Run it in your terminal. Free.'
} as const;
