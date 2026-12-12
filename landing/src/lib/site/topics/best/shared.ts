import { table } from '../../alternatives/alternative';
import type { Source } from '../topic';

export const BEST_CHECKED = '2026-12-12';

export const BEST_IMG = '/img/best';

export const DOCS_CMS: Source = { label: 'Feega docs: CMS', href: 'https://docs.feega.app/editing/content/' };
export const DOCS_COLLECTIONS: Source = { label: 'Feega docs: Markdown collections', href: 'https://docs.feega.app/editing/markdown-collections/' };
export const DOCS_STUDIO: Source = { label: 'Feega docs: Feega Studio and the Chrome extension', href: 'https://docs.feega.app/more/site-editor-extension/' };
export const FEEGA_PRICING: Source = { label: 'Feega pricing', href: 'https://www.feega.app/pricing' };

export const SANITY_PRICING: Source = { label: 'Sanity pricing', href: 'https://www.sanity.io/pricing' };
export const SANITY_DOCS: Source = { label: 'Sanity docs', href: 'https://www.sanity.io/docs' };
export const STORYBLOK_PRICING: Source = { label: 'Storyblok pricing', href: 'https://www.storyblok.com/pricing' };
export const STORYBLOK_GUIDES: Source = { label: 'Storyblok guides', href: 'https://www.storyblok.com/docs/guides' };
export const CONTENTFUL_PRICING: Source = { label: 'Contentful pricing', href: 'https://www.contentful.com/pricing/' };
export const CONTENTFUL_DOCS: Source = { label: 'Contentful developer docs', href: 'https://www.contentful.com/developers/docs/' };
export const PAYLOAD_DOCS: Source = { label: 'Payload: what is Payload', href: 'https://payloadcms.com/docs/getting-started/what-is-payload' };
export const PAYLOAD_REPO: Source = { label: 'Payload on GitHub', href: 'https://github.com/payloadcms/payload' };
export const KEYSTATIC_SITE: Source = { label: 'Keystatic', href: 'https://keystatic.com/' };
export const KEYSTATIC_REPO: Source = { label: 'Keystatic on GitHub', href: 'https://github.com/Thinkmill/keystatic' };
export const DECAP_INSTALL: Source = { label: 'Decap CMS: install', href: 'https://decapcms.org/docs/install-decap-cms/' };
export const DECAP_INTRO: Source = { label: 'Decap CMS: introduction', href: 'https://decapcms.org/docs/intro/' };
export const TINA_PRICING: Source = { label: 'TinaCMS pricing', href: 'https://tina.io/pricing' };
export const TINA_DOCS: Source = { label: 'TinaCMS docs', href: 'https://tina.io/docs/' };
export const TINA_VISUAL: Source = { label: 'TinaCMS: visual editing', href: 'https://tina.io/docs/contextual-editing/overview' };
export const STRAPI_PRICING: Source = { label: 'Strapi pricing', href: 'https://strapi.io/pricing-self-hosted' };
export const STRAPI_DOCS: Source = { label: 'Strapi docs', href: 'https://docs.strapi.io/cms/intro' };
export const DIRECTUS_PRICING: Source = { label: 'Directus pricing', href: 'https://directus.com/pricing' };
export const DIRECTUS_DOCS: Source = { label: 'Directus docs', href: 'https://directus.com/docs' };
export const NUXT_STUDIO: Source = { label: 'Nuxt Studio', href: 'https://nuxt.studio/' };
export const NUXT_CONTENT: Source = { label: 'Nuxt Content', href: 'https://content.nuxt.com/' };

export const link = (s: Source) => `<a href="${s.href}" rel="noopener">${s.label}</a>`;

export type Facts = { readonly type: string; readonly from: string; readonly support: string; readonly bestFor: string; readonly drawback: string; readonly source: Source[] };

export const entry = (intro: string, f: Facts): string =>
  `${intro}<ul><li><strong>Type.</strong> ${f.type}</li><li><strong>Starts at.</strong> ${f.from}</li><li><strong>Here.</strong> ${f.support}</li><li><strong>Best for.</strong> ${f.bestFor}</li><li><strong>Drawback.</strong> ${f.drawback}</li></ul><p class="fine">Sources: ${f.source.map(link).join(', ')}.</p>`;

export const glance = (head: readonly string[], rows: readonly (readonly string[])[]) => table(head, rows);

export const criteria = (items: readonly string[], rule: string): string => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul><p>${rule}</p>`;
