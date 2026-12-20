import tokens from '../../../../../packages/library/tokens.css?raw';
import navbarHtml from '../../../../../packages/library/items/navbar/html/index.html?raw';
import navbarCss from '../../../../../packages/library/items/navbar/html/style.css?raw';
import heroHtml from '../../../../../packages/library/items/hero-centered/html/index.html?raw';
import heroCss from '../../../../../packages/library/items/hero-centered/html/style.css?raw';
import featuresHtml from '../../../../../packages/library/items/features-grid/html/index.html?raw';
import featuresCss from '../../../../../packages/library/items/features-grid/html/style.css?raw';
import ctaHtml from '../../../../../packages/library/items/cta-band/html/index.html?raw';
import ctaCss from '../../../../../packages/library/items/cta-band/html/style.css?raw';

export const TITLE_BEFORE = 'scent, slowly made.';
export const TITLE_AFTER = 'scent, made for you.';

export type Frame = { label: string; width: number; height: number };

export const FRAMES: readonly Frame[] = [
  { label: 'Desktop 1440', width: 1440, height: 2050 },
  { label: 'Tablet 768', width: 768, height: 2050 },
  { label: 'Phone 390', width: 390, height: 2050 }
];

const COPY: ReadonlyArray<readonly [string, string]> = [
  ['yourbrand', 'aurel'],
  ['Yourbrand', 'Aurel'],
  ['the headline that says what you do', TITLE_BEFORE],
  ['One or two sentences on who it is for and what changes for them. Plain words, no buzzwords, under thirty.', 'Small batch perfume, blended by hand and refilled for life.'],
  ['version 2.0 is out', 'ambre noir is here'],
  ['get started free', 'shop the collection'],
  ['book a demo', 'our story'],
  ['free to start', 'free shipping'],
  ['no card needed', 'refills for life'],
  ['cancel anytime', '30 day returns'],
  ['product', 'collection'],
  ['pricing', 'refills'],
  ['docs', 'journal'],
  ['blog', 'story'],
  ['changelog', 'stockists'],
  ['get started', 'shop'],
  ['everything you need, nothing you don\'t', 'made slowly, kept for years'],
  ['>features<', '>the house<'],
  ['fast by default', 'small batch'],
  ['Pages load in a blink and stay quick as the project grows.', 'Forty bottles per blend, poured by hand.'],
  ['edit in place', 'refill for life'],
  ['Click what you see and change it. No hunting through files.', 'Send the empty bottle back, get it filled.'],
  ['built on your stack', 'real ingredients'],
  ['Works with the framework and the styles you already use.', 'Ambrette, vetiver and oud from named growers.'],
  ['private by design', 'no animal testing'],
  ['Your data stays yours. Nothing leaves without you asking.', 'Never tested, never will be.'],
  ['made for teams', 'made to gift'],
  ['Comments, reviews and roles, right where the work happens.', 'Wrapped in linen, with a handwritten note.'],
  ['clear numbers', 'honest pricing'],
  ['See what changed and what it did, without a separate tool.', 'One price per size. No launch markups.'],
  ['ready when you are', 'find your signature'],
  ['Set up in two minutes. Free until your team grows.', 'Try the discovery set. Three scents, free returns.'],
  ['talk to us', 'find a boutique']
];

const FONT = `@font-face{font-family:'BDO Grotesk';src:url('/site/fonts/bdo-grotesk-variable.woff2') format('woff2');font-weight:300 900;font-display:swap}`;

const THEME = `:root{--feega-font:'BDO Grotesk',system-ui,sans-serif;--feega-font-display:'BDO Grotesk',system-ui,sans-serif;--feega-text-display:clamp(3rem,8vw,6.5rem)}html,body{margin:0;background:var(--feega-bg);overflow:hidden}`;

const EDITS = `
.fl-hero-centered .title,.fl-hero-centered .cta .fl-btn--primary,.fl-hero-centered .inner{transition:all .5s var(--feega-ease)}
html[data-btn] .fl-hero-centered .cta .fl-btn--primary{background:#2f6bff;border-color:#2f6bff;color:#fff;border-radius:10px}
html[data-layout] .fl-hero-centered .inner{align-items:flex-start;text-align:left}
html[data-layout] .fl-hero-centered .cta{flex-direction:column;align-items:stretch;width:min(100%,17rem)}
html[data-layout] .fl-hero-centered .points{justify-content:flex-start}
html[data-layout] .fl-features-grid .grid{grid-template-columns:repeat(2,minmax(0,1fr))}
html[data-layout] .fl-features-grid li{padding:var(--feega-space-4)}
html[data-layout] .fl-features-grid li .fl-px{margin-bottom:var(--feega-space-3)}
html[data-layout] .fl-features-grid h3{font-size:.9rem}
html[data-sel="heading"] .fl-hero-centered .title,html[data-sel="button"] .fl-hero-centered .cta .fl-btn--primary,html[data-sel="layout"] .fl-hero-centered .inner{outline:calc(1.5px * var(--k,3)) solid #2f6bff;outline-offset:calc(3px * var(--k,3))}
`;

const bodyOf = (html: string): string => COPY.reduce((acc, [from, to]) => acc.split(from).join(to), html);

export const PAGE_HTML = `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${FONT}${tokens}${THEME}${navbarCss}${heroCss}${featuresCss}${ctaCss}${EDITS}</style></head><body>${bodyOf(navbarHtml)}${bodyOf(heroHtml)}${bodyOf(featuresHtml)}${bodyOf(ctaHtml)}</body></html>`;

export enum Pick {
  None = '',
  Heading = 'heading',
  Button = 'button',
  Layout = 'layout'
}

export type Edits = { pick: Pick; text: boolean; button: boolean; layout: boolean };

const PICKS: ReadonlyArray<readonly [number, number, Pick]> = [
  [0.08, 0.34, Pick.Heading],
  [0.38, 0.64, Pick.Button],
  [0.68, 0.94, Pick.Layout]
];

export const editsAt = (p: number): Edits => ({
  pick: PICKS.find(([from, to]) => p >= from && p <= to)?.[2] ?? Pick.None,
  text: p >= 0.14,
  button: p >= 0.44,
  layout: p >= 0.74
});

export const FINAL_EDITS: Edits = { pick: Pick.None, text: true, button: true, layout: true };
