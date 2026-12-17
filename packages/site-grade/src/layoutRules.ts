import { buttons, contrastFailures, emphasis, labelOf } from './measure';
import { HEADING, inChrome, median, pass, registerRules, sel, text, titleAndSubtitle, type Ctx, type Outcome, type RuleDef } from './rules';
import { selectorOf, type Node } from './scan';
import { sectionsOf, type Kind, type Section } from './sections';

const cache = new WeakMap<Document, Section[]>();
const sectionsFor = (c: Ctx): Section[] => {
  const hit = cache.get(c.doc);
  if (hit) {
    return hit;
  }
  const made = sectionsOf(c.doc, c.byEl, c.viewport);
  cache.set(c.doc, made);
  return made;
};

const MIN_SECTIONS = 4;
const PAGE_WORDS = (c: Ctx) => text(c).reduce((s, n) => s + n.textChars, 0);
const secSel = (s: Section) => selectorOf(s.el);
const pattern = (s: Section) => `${s.kind}|${s.tone}|${s.bleed ? 'bleed' : 'box'}|${s.media >= 0.25 ? 'media' : 'text'}|${s.cols}`;
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean);
const NA: Outcome = null;

const BUZZ = /\b(revolutioni[sz]e[sd]?|revolutionary|unlock(?:s|ed|ing)?|seamless(?:ly)?|supercharge[sd]?|next[- ]gen(?:eration)?|cutting[- ]edge|game[- ]?chang(?:er|ing)|empower(?:s|ed|ing)?|leverag(?:e|es|ed|ing)|synerg(?:y|ies)|innovative|world[- ]class|best[- ]in[- ]class|state[- ]of[- ]the[- ]art|turbocharge[sd]?|elevate[sd]?|reimagin(?:e|ed|ing)|transform(?:s|ed|ing)? your|take your .{0,20} to the next level|10x|all[- ]in[- ]one|end[- ]to[- ]end|holistic|robust|effortless(?:ly)?)\b/gi;
const AI_NO_OBJECT = /\bAI[- ]powered\b(?!\s+\w+\s+(?:for|that|to))/gi;
const VAGUE_HEAD = /\b(everything|better|smarter|future|simple|simply|powerful|modern|easy|easier|all[- ]in[- ]one|platform|solution|solutions|experience|journey|world|next)\b/gi;
const GENERIC_CTA = new Set(['learn more', 'click here', 'submit', 'read more', 'more', 'here', 'go', 'continue', 'see more', 'find out more']);
const HALF_GENERIC_CTA = new Set(['get started', 'start now', 'sign up', 'join now', 'try it', 'try now']);
const PROOF = /(\d[\d,.]*\s?(%|\+|x|k\b|m\b|b\b|mp\b|gb\b|tb\b|million|billion|thousand|customers|users|teams|companies|developers|countries|reviews|stars|hours|minutes|seconds|ms|days|weeks|years)|[$€£]\s?\d|#\s?1\b|\b\d{2,}[,.]?\d*\b)/gi;

function syllables(w: string): number {
  const word = w.toLowerCase().replace(/[^a-z]/g, '');
  if (!word) {
    return 0;
  }
  const groups = word.replace(/e$/, '').match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

function flesch(t: string): { ease: number; sentence: number } | null {
  const sentences = t.split(/[.!?]+\s+|\n+/).map((x) => x.trim()).filter((x) => words(x).length >= 3);
  const ws = words(t).filter((w) => /[a-z]/i.test(w));
  if (sentences.length < 2 || ws.length < 40) {
    return null;
  }
  const syl = ws.reduce((s, w) => s + syllables(w), 0);
  const sentence = ws.length / sentences.length;
  return { ease: 206.835 - 1.015 * sentence - 84.6 * (syl / ws.length), sentence };
}

const bodyCopy = (c: Ctx): string =>
  c.nodes
    .filter((n) => n.tag === 'p' && n.textChars >= 40 && !inChrome(n))
    .map((n) => (n.el.textContent ?? '').trim())
    .join('\n');

function hero(c: Ctx): { title: Node; sub: string; scope: Element; ctas: Node[] } | null {
  const title = c.nodes.find((n) => n.tag === 'h1' && n.textChars > 0 && n.rect.width > 8 && n.rect.height > 8 && n.rect.top < c.viewportH * 1.5);
  if (!title) {
    return null;
  }
  const pair = titleAndSubtitle(c);
  const near = c.nodes.find((n) => n.el !== title.el && !title.el.contains(n.el) && ['p', 'div', 'span', 'h2', 'h3'].includes(n.tag) && n.textChars >= 20 && n.fs <= title.fs && n.rect.top >= title.rect.bottom - 4 && n.rect.top - title.rect.bottom < 320 && !n.el.closest('a, button, nav'));
  const scope = title.el.closest('section, header, main > div') ?? title.el.parentElement?.parentElement ?? title.el;
  const ctas = buttons(c.nodes).filter((b) => scope.contains(b.el) && !b.el.closest('nav') && b.rect.top < c.viewportH * 1.2);
  return { title, sub: pair ? (pair.sub.el.textContent ?? '').trim() : near ? (near.el.textContent ?? '').trim() : '', scope, ctas };
}

const heroWords = (c: Ctx): { h: Node; sub: string } | null => {
  const h = hero(c);
  return h ? { h: h.title, sub: h.sub } : null;
};

const KINDS_REQUIRED: readonly Kind[] = ['hero', 'footer'];


const FOOTER_SOURCES = 'NN/g (footer navigation and site map); GOV.UK footer; Apple and Stripe footers';
const SOCIAL_HOST = /(twitter|x|linkedin|github|youtube|instagram|facebook|discord|tiktok|threads|bsky|mastodon|medium|dribbble)\.(com|app|social|gg|co)/i;
const LEGAL = /privacy|terms|legal|cookie|imprint|impressum|security|gdpr|licen[cs]e|accessibility/i;
const CONTACT = /contact|support|help|email|@|address|\+?\d[\d\s().-]{7,}|about|careers|company/i;
const ENOUGH_SCREENS = 2;

function footerOf(c: Ctx): Element | null {
  const all = Array.from(c.doc.querySelectorAll('footer, [role="contentinfo"]')).filter((x) => c.byEl.has(x));
  const f = all.sort((a, b) => (b.querySelectorAll('a').length) - (a.querySelectorAll('a').length))[0] ?? null;
  const screens = (c.doc.documentElement.scrollHeight || 1) / c.viewportH;
  return f && c.byEl.has(f) && screens >= ENOUGH_SCREENS ? f : null;
}

const footerLinks = (f: Element) => Array.from(f.querySelectorAll('a[href]')).filter((a) => a.getBoundingClientRect().width > 0);

function linkGroups(f: Element): number {
  const lists = Array.from(f.querySelectorAll('ul, ol, nav')).filter((l) => !l.parentElement?.closest('ul, ol') && l.querySelectorAll('a[href]').length >= 2);
  const parents = new Set(Array.from(f.querySelectorAll('a[href]')).map((a) => a.parentElement).filter((p): p is HTMLElement => !!p && !p.closest('ul, ol') && Array.from(p.children).filter((k) => k.tagName === 'A').length >= 3));
  return lists.length + parents.size;
}

const FOOTER_DEFS: readonly RuleDef[] = [
  {
    id: 'footer-groups',
    category: 'layout',
    title: 'Footer links grouped in labelled columns',
    max: 4,
    why: 'Footer links belong in two or more labelled groups (Product, Company, Legal). A flat run of links cannot be scanned.',
    fix: 'Group links under short column headings.',
    sources: FOOTER_SOURCES,
    run: (c) => {
      const f = footerOf(c);
      if (!f) {
        return NA;
      }
      const links = footerLinks(f).length;
      const groups = linkGroups(f);
      const labelled = Array.from(f.querySelectorAll('ul, ol, nav, div')).filter((l) => l.querySelectorAll('a[href]').length >= 2 && l.querySelectorAll('a[href]').length <= 30).filter((l) => l.querySelectorAll('a[href]').length >= 2 && (!!l.previousElementSibling || !!l.getAttribute('aria-label') || !!l.parentElement?.querySelector('h2, h3, h4, h5, h6, strong, [class*="title" i], [class*="heading" i]'))).length;
      return pass(links >= 8 && groups < 2 ? 1 : links >= 8 && labelled < 2 ? 0.5 : 0, `${links} links in ${groups} groups, ${labelled} labelled`, selectorOf(f));
    }
  },
  {
    id: 'footer-legal',
    category: 'layout',
    title: 'Legal links in the footer',
    max: 3,
    why: 'Privacy and terms links are expected in the footer and often required (GDPR, app stores).',
    fix: 'Add Privacy and Terms links.',
    sources: `${FOOTER_SOURCES}; GOV.UK (privacy and cookies in footer)`,
    run: (c) => {
      const f = footerOf(c);
      return f ? pass(footerLinks(f).some((a) => LEGAL.test(`${a.textContent ?? ''} ${a.getAttribute('href') ?? ''}`)) ? 0 : 1, 'no privacy, terms or legal link', selectorOf(f)) : NA;
    }
  },
  {
    id: 'footer-contact',
    category: 'layout',
    title: 'Contact or company information',
    max: 3,
    why: 'A contact route or company line (about, support, email, address) shows who is behind the page.',
    fix: 'Add a contact or about link, or a company line.',
    sources: `${FOOTER_SOURCES}; NN/g (credibility: show who is behind the site)`,
    run: (c) => {
      const f = footerOf(c);
      if (!f) {
        return NA;
      }
      const t = (f as HTMLElement).innerText ?? f.textContent ?? '';
      const ok = CONTACT.test(t) || !!f.querySelector('a[href^="mailto:"], a[href^="tel:"]') || /©|\(c\)|copyright/i.test(t);
      return pass(ok ? 0 : 1, 'no contact, about or company line', selectorOf(f));
    }
  },
  {
    id: 'footer-social',
    category: 'layout',
    title: 'Social icon links have accessible names',
    max: 3,
    why: 'Icon-only social links without text or an aria-label are announced as "link" by screen readers.',
    fix: 'Add aria-label="Twitter" (or the network name) to each icon link.',
    sources: 'WCAG 2.2 SC 2.4.4 Link Purpose and 4.1.2 Name, Role, Value; GOV.UK footer',
    run: (c) => {
      const f = footerOf(c);
      if (!f) {
        return NA;
      }
      const social = footerLinks(f).filter((a) => SOCIAL_HOST.test(a.getAttribute('href') ?? ''));
      const bad = social.filter((a) => !(a.textContent ?? '').trim() && !a.getAttribute('aria-label') && !a.getAttribute('aria-labelledby') && !a.getAttribute('title') && !a.querySelector('img[alt]:not([alt=""]), svg title'));
      return pass(social.length ? bad.length / social.length : 0, `${bad.length} of ${social.length} social links have no accessible name`, bad[0] ? selectorOf(bad[0]) : selectorOf(f));
    }
  },
  {
    id: 'footer-year',
    category: 'layout',
    title: 'Copyright year is current',
    max: 2,
    why: 'A copyright year older than last year signals an abandoned page.',
    fix: 'Update the year or generate it at build time.',
    sources: 'NN/g (credibility: signs of upkeep); GOV.UK footer',
    run: (c) => {
      const f = footerOf(c);
      if (!f) {
        return NA;
      }
      const m = ((f as HTMLElement).innerText ?? f.textContent ?? '').match(/(?:©|\(c\)|copyright)\D{0,12}((?:19|20)\d{2})(?:\s?[-–]\s?((?:19|20)\d{2}))?/i);
      if (!m) {
        return NA;
      }
      const year = Number(m[2] ?? m[1]);
      const now = new Date().getFullYear();
      return pass(year >= now - 1 ? 0 : 1, `copyright year ${year}, current year ${now}`, selectorOf(f));
    }
  },
  {
    id: 'footer-legibility',
    category: 'layout',
    title: 'Footer text at least 12px with AA contrast',
    max: 3,
    why: 'Footer links are small and grey by habit; below 12px or under 4.5:1 they become unreadable (WCAG 1.4.3).',
    fix: 'Use 12–14px text and a grey that reaches 4.5:1.',
    sources: 'WCAG 2.2 SC 1.4.3; Carbon 12px floor; Apple HIG 11pt minimum',
    run: (c) => {
      const f = footerOf(c);
      if (!f) {
        return NA;
      }
      const inside = c.nodes.filter((n) => f.contains(n.el));
      const tiny = inside.filter((n) => n.textChars > 0 && n.fs < 12);
      const { fails, checked } = contrastFailures(inside);
      const share = checked ? fails.length / checked : 0;
      const bad = tiny.length > 2 ? 0.5 : 0;
      return pass(Math.min(1, bad + (share > 0.2 ? share : 0)), `${tiny.length} text runs under 12px, ${fails.length} of ${checked} fail 4.5:1${fails[0] ? ` (${Math.round(fails[0].ratio * 10) / 10}:1)` : ''}`, fails[0] ? sel(fails[0].node) : tiny[0] ? sel(tiny[0]) : selectorOf(f));
    }
  },
  {
    id: 'footer-grid',
    category: 'layout',
    title: 'Footer follows the page grid',
    max: 2,
    why: 'The footer content should start on the same left edge as the page content and sit in a container of similar width.',
    fix: 'Reuse the page container in the footer.',
    sources: 'Material 3 layout (consistent margins); GOV.UK layout; Refactoring UI alignment',
    run: (c) => {
      const f = footerOf(c);
      if (!f) {
        return NA;
      }
      const first = c.nodes.find((n) => f.contains(n.el) && n.textChars > 0 && n.rect.width > 8);
      const page = c.nodes.find((n) => !f.contains(n.el) && HEADING.test(n.tag) && n.textChars > 0 && n.cs.textAlign !== 'center' && n.rect.left > 0);
      if (!first || !page) {
        return NA;
      }
      const off = Math.abs(first.rect.left - page.rect.left);
      return pass(off > 48 && first.cs.textAlign !== 'center' ? Math.min(1, (off - 48) / 96) : 0, `footer content starts at ${Math.round(first.rect.left)}px, page headings at ${Math.round(page.rect.left)}px`, selectorOf(f));
    }
  },
  {
    id: 'footer-dump',
    category: 'layout',
    title: 'No link dump in the footer',
    max: 3,
    why: 'Forty or more links in few groups, or the same link repeated, is a dump. Large sites with five or more labelled groups are a sitemap and fine.',
    fix: 'Group the links or cut the duplicates.',
    sources: FOOTER_SOURCES,
    run: (c) => {
      const f = footerOf(c);
      if (!f) {
        return NA;
      }
      const links = footerLinks(f);
      const hrefs = links.map((a) => a.getAttribute('href') ?? '');
      const dup = hrefs.length - new Set(hrefs).size;
      const groups = linkGroups(f);
      const dump = links.length >= 40 && groups < 5;
      return pass(dump ? 1 : dup >= 8 && links.length >= 20 ? 0.5 : 0, `${links.length} footer links in ${groups} groups, ${dup} repeated`, selectorOf(f));
    }
  }
];

export const LAYOUT_DEFS: readonly RuleDef[] = [
  {
    id: 'layout-sequence',
    category: 'layout',
    title: 'No three identical sections in a row',
    max: 6,
    why: 'Three consecutive sections with the same background, width, columns and media balance read as a template stack; the page needs a change of pace.',
    fix: 'Alternate full-bleed bands with contained sections, text-led with media-led, light with dark.',
    sources: 'Refactoring UI (create visual variety); Stripe and Apple landing pages alternate bands and media',
    run: (c) => {
      const s = sectionsFor(c);
      if (s.length < MIN_SECTIONS) {
        return NA;
      }
      let run = 1;
      let worst = 1;
      let at = s[0];
      for (let i = 1; i < s.length; i++) {
        run = pattern(s[i]) === pattern(s[i - 1]) ? run + 1 : 1;
        if (run > worst) {
          worst = run;
          at = s[i];
        }
      }
      return pass(worst >= 3 ? Math.min(1, (worst - 2) / 3) : 0, `${worst} identical sections in a row (${pattern(at)}) among ${s.length}`, secSel(at));
    }
  },
  {
    id: 'layout-alternation',
    category: 'layout',
    title: 'Sections change tone, width or media',
    max: 4,
    why: 'Pages that alternate dark and light, full-bleed and contained, text and media keep the reader moving. Under a third of neighbouring pairs differing is monotone.',
    fix: 'Change background, width or content type on at least every other section.',
    sources: 'Refactoring UI (use backgrounds to separate sections); Apple product pages alternate dark/light bands',
    run: (c) => {
      const s = sectionsFor(c);
      if (s.length < MIN_SECTIONS + 1) {
        return NA;
      }
      const changed = s.slice(1).filter((x, i) => x.tone !== s[i].tone || x.bleed !== s[i].bleed || (x.media >= 0.25) !== (s[i].media >= 0.25) || x.cols !== s[i].cols).length / (s.length - 1);
      return pass(changed < 0.4 ? (0.4 - changed) / 0.4 : 0, `${Math.round(changed * 100)}% of ${s.length - 1} section transitions change tone, width, media or columns (target ≥40%)`, 'sections');
    }
  },
  {
    id: 'layout-hero-composition',
    category: 'layout',
    title: 'Hero: headline, subline, at most two actions',
    max: 5,
    why: 'A hero states one thing: a headline, one supporting line and no more than two actions. A missing subline leaves the claim unexplained; more than two actions split the click.',
    fix: 'Add a one-sentence subline under the headline and keep two actions: one primary, one secondary.',
    sources: 'NN/g (users scan, state the point first); Refactoring UI (hierarchy); Stripe and Linear hero pattern',
    run: (c) => {
      const h = hero(c);
      if (!h) {
        return NA;
      }
      const problems: string[] = [];
      if (words(h.sub).length < 4) {
        problems.push('no subline under the headline');
      }
      if (h.ctas.length > 2) {
        problems.push(`${h.ctas.length} actions in the hero`);
      }
      if (h.ctas.length === 0) {
        problems.push('no action in the hero');
      }
      return pass(problems.length / 2, problems.join(', '), sel(h.title));
    }
  },
  {
    id: 'layout-hero-media',
    category: 'layout',
    title: 'Hero shows the real product, not stock or an abstract blob',
    max: 3,
    why: 'Real product media proves the claim. A hero whose only visual is a gradient blob or a stock photo tells the visitor nothing about the product.',
    fix: 'Show the actual product UI or output in the hero.',
    sources: 'NN/g (images that convey information beat decoration); Stripe, Linear and Vercel heroes show product',
    run: (c) => {
      const h = hero(c);
      if (!h) {
        return NA;
      }
      const media = Array.from(h.scope.querySelectorAll('img, video, canvas, svg, picture, iframe')).filter((m) => { const r = m.getBoundingClientRect(); return r.width >= 160 && r.height >= 120; });
      const stock = media.filter((m) => /unsplash|pexels|shutterstock|istock|stock|placeholder|lorem|picsum|dummyimage/i.test(`${m.getAttribute('src') ?? ''} ${m.getAttribute('alt') ?? ''}`));
      if (stock.length) {
        return pass(1, `${stock.length} stock or placeholder image in the hero: ${(stock[0].getAttribute('src') ?? '').slice(-40)}`, selectorOf(stock[0]));
      }
      const blob = !media.length && c.nodes.some((n) => h.scope.contains(n.el) && /gradient\(/.test(n.cs.backgroundImage) && n.rect.width * n.rect.height > c.viewport * c.viewportH * 0.25);
      return pass(blob ? 1 : 0, 'the hero visual is only a gradient background', sel(h.title));
    }
  },
  {
    id: 'layout-grid-columns',
    category: 'layout',
    title: 'Consistent column counts',
    max: 3,
    why: 'Grids should use one underlying column system: rows of 2, 3 or 4 items. Many different counts show no grid.',
    fix: 'Keep rows to the same 12-column divisions (2, 3, 4).',
    sources: 'Material 3 layout grid (4/8/12 columns); Carbon 2x grid; Refactoring UI',
    run: (c) => {
      const s = sectionsFor(c).filter((x) => x.cols >= 2);
      const counts = new Set(s.map((x) => x.cols));
      return pass(counts.size > 3 ? (counts.size - 3) / 3 : 0, `${counts.size} different column counts across sections: ${[...counts].sort().join(', ')}`, 'sections');
    }
  },
  {
    id: 'layout-section-alignment',
    category: 'layout',
    title: 'Sections share the same content edge',
    max: 4,
    why: 'Section headings should hang off the same left edge (or all be centred); each section with its own edge breaks the page grid.',
    fix: 'Give every section the same container and horizontal padding.',
    sources: 'Material 3 layout (consistent margins); GOV.UK layout; Refactoring UI',
    run: (c) => {
      const edges = new Map<number, Section>();
      for (const s of sectionsFor(c)) {
        const t = c.nodes.find((n) => s.el.contains(n.el) && HEADING.test(n.tag) && n.textChars > 0);
        if (!t) {
          continue;
        }
        const centred = t.cs.textAlign === 'center' && Math.abs(t.rect.left + t.rect.width / 2 - c.viewport / 2) < 6;
        edges.set(centred ? -1 : Math.round(t.rect.left / 16) * 16, s);
      }
      return pass(edges.size > 3 ? (edges.size - 3) / 3 : 0, `${edges.size} different heading edges: ${[...edges.keys()].map((k) => (k === -1 ? 'centre' : `${k}px`)).join(', ')}`, 'sections');
    }
  },
  {
    id: 'layout-section-gaps',
    category: 'layout',
    title: 'Equal space between sections',
    max: 4,
    why: 'Sections are separated by a repeating vertical gap; a coefficient of variation over 0.5 in the gaps makes the page rhythm irregular.',
    fix: 'Use one or two section padding tokens.',
    sources: 'GOV.UK spacing scale; Atlassian spacing; Refactoring UI (limited spacing set)',
    run: (c) => {
      const s = sectionsFor(c).filter((x) => x.kind !== 'footer');
      const gaps: number[] = [];
      for (const x of s) {
        const inner = c.nodes.filter((n) => x.el.contains(n.el) && (n.textChars > 0 || n.tag === 'img') && n.rect.width > 8);
        if (inner.length) {
          gaps.push(Math.min(...inner.map((n) => n.rect.top)) - x.node.rect.top);
        }
      }
      const g = gaps.filter((v) => v >= 0);
      if (g.length < 4) {
        return NA;
      }
      const m = g.reduce((a, b) => a + b, 0) / g.length;
      const sd = Math.sqrt(g.reduce((a, b) => a + (b - m) ** 2, 0) / g.length);
      const cv = m ? sd / m : 0;
      return pass(cv > 0.6 ? Math.min(1, (cv - 0.6) / 0.6) : 0, `top padding of ${g.length} sections averages ${Math.round(m)}px with variation ${Math.round(cv * 100) / 100} (target ≤0.6)`, 'sections');
    }
  },
  {
    id: 'layout-balance',
    category: 'layout',
    title: 'Visual weight is balanced',
    max: 2,
    why: 'Content mass pulled to one side of the first three screens leaves the other side empty.',
    fix: 'Balance text and media across the page width.',
    sources: 'Refactoring UI (balance and alignment); Apple HIG layout',
    run: (c) => {
      const items = c.nodes.filter((n) => (n.textChars > 0 || ['img', 'video', 'svg', 'canvas'].includes(n.tag)) && n.rect.top < c.viewportH * 3 && n.rect.width > 8 && n.cs.position !== 'fixed');
      const total = items.reduce((s, n) => s + n.rect.width * n.rect.height, 0);
      if (!total) {
        return NA;
      }
      const cx = items.reduce((s, n) => s + (n.rect.left + n.rect.width / 2) * n.rect.width * n.rect.height, 0) / total;
      const off = Math.abs(cx - c.viewport / 2) / c.viewport;
      return pass(off > 0.2 ? Math.min(1, (off - 0.2) / 0.2) : 0, `content centre of mass ${Math.round(cx)}px of ${c.viewport}px (${Math.round(off * 100)}% off centre)`, 'document');
    }
  },
  {
    id: 'layout-section-count',
    category: 'layout',
    title: 'Section count fits the page length',
    max: 3,
    why: 'Pages need enough sections to pace the content: under one per 2.5 screens leaves a monolith, over two per screen is fragmentation.',
    fix: 'Group related content into sections about one screen each.',
    sources: 'NN/g (chunking and scannability); Refactoring UI',
    run: (c) => {
      const s = sectionsFor(c);
      const screens = (c.doc.documentElement.scrollHeight || 1) / c.viewportH;
      if (screens < 1.5) {
        return NA;
      }
      const per = s.length / screens;
      return pass(per < 0.4 ? 1 : per > 2.5 ? 0.6 : 0, `${s.length} sections across ${screens.toFixed(1)} screens (${per.toFixed(1)} per screen, target 0.4–2.5)`, 'document');
    }
  },
  {
    id: 'layout-footer',
    category: 'layout',
    title: 'An organised footer',
    max: 4,
    why: 'A footer closes the page and holds navigation: at least six links, grouped in lists or columns.',
    fix: 'Add a footer with grouped link columns.',
    sources: 'NN/g (footer navigation and site map); GOV.UK footer; Apple and Stripe footers',
    run: (c) => {
      const screens = (c.doc.documentElement.scrollHeight || 1) / c.viewportH;
      if (screens < 2) {
        return NA;
      }
      const f = footerOf(c) ?? c.doc.querySelector('footer, [role="contentinfo"]');
      if (!f) {
        return pass(1, 'no <footer> found', 'document');
      }
      const links = f.querySelectorAll('a[href]').length;
      const groups = f.querySelectorAll('ul, ol, nav, [class*="col" i]').length;
      return pass(links < 6 ? 0.8 : groups < 2 ? 0.4 : 0, `footer has ${links} links in ${groups} groups`, selectorOf(f));
    }
  },
  {
    id: 'sections-completeness',
    category: 'sections',
    title: 'Hero, proof, content and a closing action',
    max: 8,
    why: 'Best-practice landing pages open with a hero, show proof (logos, testimonials, numbers), explain with features or product shots and close with an action band or footer.',
    fix: 'Add the missing section types.',
    sources: 'NN/g (credibility and proof); Stripe, Linear, Vercel and Apple pages; Refactoring UI',
    run: (c) => {
      const s = sectionsFor(c);
      const total = (c.doc.documentElement.scrollHeight || 1) / c.viewportH;
      if (s.length < MIN_SECTIONS || total < 2) {
        return NA;
      }
      const has = (k: Kind) => s.some((x) => x.kind === k);
      const missing: string[] = [];
      if (!has('hero')) {
        missing.push('hero');
      }
      if (!has('logos') && !has('testimonials') && !PROOF.test(s.map((x) => x.text).join(' ').slice(0, 6000))) {
        missing.push('proof (logos, testimonials or numbers)');
      }
      PROOF.lastIndex = 0;
      if (!has('features') && !has('product')) {
        missing.push('features or product shots');
      }
      if (!has('cta') && !has('pricing') && !has('footer')) {
        missing.push('closing action');
      }
      return pass(missing.length / 3, `section types found: ${[...new Set(s.map((x) => x.kind))].join(', ')}; missing ${missing.join(', ')}`, 'sections');
    }
  },
  {
    id: 'sections-order',
    category: 'sections',
    title: 'Sections in landing-page order',
    max: 5,
    why: 'Hero first, proof close to the top, features before pricing, pricing before FAQ, the action band near the end, footer last.',
    fix: 'Reorder: hero, proof, features/product, pricing, FAQ, closing action, footer.',
    sources: 'NN/g (inverted pyramid, answers first); Stripe and Linear landing sequences',
    run: (c) => {
      const s = sectionsFor(c);
      if (s.length < MIN_SECTIONS) {
        return NA;
      }
      const idx = (k: Kind) => s.findIndex((x) => x.kind === k);
      const problems: string[] = [];
      const hero0 = idx('hero');
      if (hero0 > 1) {
        problems.push(`hero is section ${hero0 + 1}`);
      }
      const foot = idx('footer');
      if (foot >= 0 && foot !== s.length - 1) {
        problems.push('footer is not last');
      }
      const price = idx('pricing');
      const faq = idx('faq');
      if (price >= 0 && faq >= 0 && faq < price) {
        problems.push('FAQ before pricing');
      }
      const cta = idx('cta');
      const feat = Math.max(idx('features'), idx('product'));
      if (cta >= 0 && feat >= 0 && cta < Math.min(...[idx('features'), idx('product')].filter((v) => v >= 0))) {
        problems.push('action band before the content');
      }
      return pass(problems.length / 2, problems.join(', '), 'sections');
    }
  },
  {
    id: 'sections-template-stack',
    category: 'sections',
    title: 'Not the template stack',
    max: 8,
    why: 'Icon grid, icon grid, testimonial carousel, generic action band is the stack of every page template. Repeated icon grids carry no argument.',
    fix: 'Replace one icon grid with a product shot or a concrete example.',
    sources: 'Refactoring UI (avoid generic card grids); NN/g (generic content has no value); feega.app slop catalogue',
    run: (c) => {
      const s = sectionsFor(c);
      const icon = s.filter((x) => x.iconGrid).length;
      const t = s.findIndex((x) => x.kind === 'testimonials');
      const last = s.findIndex((x) => x.kind === 'cta');
      const stack = icon >= 2 && t >= 0 && last > t;
      return pass(stack ? 1 : icon >= 3 ? 0.7 : icon >= 2 ? 0.35 : 0, `${icon} icon-grid sections${stack ? ', then testimonials, then a closing action band' : ''}`, 'sections');
    }
  },
  {
    id: 'sections-empty',
    category: 'sections',
    title: 'No empty or placeholder sections',
    max: 6,
    why: 'Sections with lorem ipsum, "coming soon" or only a few words and no media are unfinished or purely decorative.',
    fix: 'Fill or remove the section.',
    sources: 'NN/g (content quality, no filler); feega.app slop catalogue (placeholder copy)',
    run: (c) => {
      const s = sectionsFor(c).filter((x) => x.kind !== 'footer');
      const bad = s.filter((x) => /lorem ipsum|dolor sit amet|your (text|title|heading) here|coming soon|placeholder|todo\b/i.test(x.text) || (x.words < 6 && x.media < 0.15 && x.node.rect.height > 160 && x.kind !== 'logos' && !x.el.querySelector('img, video, canvas, svg, iframe, picture, input, button, a[href], [role="img"]')));
      return pass(s.length ? Math.min(1, bad.length / Math.max(2, s.length / 3)) : 0, `${bad.length} of ${s.length} sections empty or placeholder${bad[0] ? ` (${bad[0].words} words)` : ''}`, bad[0] ? secSel(bad[0]) : 'sections');
    }
  },
  {
    id: 'sections-duplicates',
    category: 'sections',
    title: 'No duplicated sections',
    max: 5,
    why: 'Repeating a section verbatim is padding.',
    fix: 'Remove the duplicate.',
    sources: 'NN/g (concise, non-redundant content); Refactoring UI',
    run: (c) => {
      const seen = new Map<string, Section>();
      let dup: Section | null = null;
      for (const s of sectionsFor(c)) {
        const key = s.text.toLowerCase().slice(0, 140);
        if (key.length < 40) {
          continue;
        }
        if (seen.has(key)) {
          dup = s;
          break;
        }
        seen.set(key, s);
      }
      return pass(dup ? 1 : 0, dup ? `"${dup.text.slice(0, 60)}" appears twice` : '', dup ? secSel(dup) : 'sections');
    }
  },
  {
    id: 'sections-variety',
    category: 'sections',
    title: 'At least three section types',
    max: 4,
    why: 'A page of one repeated section type argues one point repeatedly.',
    fix: 'Mix features, product shots, proof and action sections.',
    sources: 'Refactoring UI (variety); NN/g',
    run: (c) => {
      const s = sectionsFor(c);
      if (s.length < MIN_SECTIONS + 1) {
        return NA;
      }
      const kinds = new Set(s.filter((x) => !KINDS_REQUIRED.includes(x.kind)).map((x) => x.kind));
      return pass(kinds.size >= 3 ? 0 : (3 - kinds.size) / 3, `${kinds.size} section types besides hero and footer: ${[...kinds].join(', ')}`, 'sections');
    }
  },
  {
    id: 'copy-headline-length',
    category: 'copy',
    title: 'Headline of ten words or fewer',
    max: 4,
    why: 'Short headlines are read; beyond ten words they are skimmed. Over 14 words is a paragraph.',
    fix: 'Cut the headline to the one claim, under ten words.',
    sources: 'NN/g (write short, front-load); Refactoring UI; Apple and Stripe headlines under 8 words',
    run: (c) => {
      const h = heroWords(c);
      if (!h) {
        return NA;
      }
      const n = words(h.h.el.textContent ?? '').length;
      return pass(n <= 10 ? 0 : Math.min(1, (n - 10) / 6), `h1 has ${n} words (target ≤10)`, sel(h.h));
    }
  },
  {
    id: 'copy-concrete',
    category: 'copy',
    title: 'Hero says what the product does',
    max: 6,
    why: 'Buzzwords (revolutionize, unlock, seamless, supercharge, next-gen, "AI-powered" with no object) replace claims. Concrete nouns and verbs tell the visitor what they get.',
    fix: 'Name the product category and the action: "Plan sprints and track bugs", not "Unlock seamless productivity".',
    sources: 'NN/g (plain language, concrete claims); Refactoring UI; Stripe and Linear name what the product does',
    run: (c) => {
      const h = heroWords(c);
      if (!h) {
        return NA;
      }
      const t = `${h.h.el.textContent ?? ''} ${h.sub}`;
      const hits = [...(t.match(BUZZ) ?? []), ...(t.match(AI_NO_OBJECT) ?? [])];
      BUZZ.lastIndex = 0;
      return pass(Math.min(1, hits.length / 2), `${hits.length} buzzword${hits.length === 1 ? '' : 's'} in the hero: ${hits.slice(0, 3).join(', ')}`, sel(h.h));
    }
  },
  {
    id: 'copy-slogan-specific',
    category: 'copy',
    title: 'Headline is specific, not a slogan',
    max: 4,
    why: 'Headlines built from vague words (better, smarter, future, everything, simple, powerful, platform) could belong to any product.',
    fix: 'Replace the vague words with what the product is and does.',
    sources: 'NN/g (specific over vague); Refactoring UI',
    run: (c) => {
      const h = heroWords(c);
      if (!h) {
        return NA;
      }
      const t = h.h.el.textContent ?? '';
      const vague = t.match(VAGUE_HEAD) ?? [];
      const ws = words(t).length;
      const specific = /\d/.test(t) || /[A-Z][a-z]+/.test(t.slice(1).replace(/^[A-Z]/, '')) ;
      return pass(vague.length >= 2 ? 1 : vague.length === 1 && ws <= 5 && !specific ? 0.6 : 0, `vague words in the headline: ${vague.join(', ') || 'none'} ("${t.trim().slice(0, 60)}")`, sel(h.h));
    }
  },
  {
    id: 'copy-subline',
    category: 'copy',
    title: 'Subline explains what and for whom',
    max: 4,
    why: 'The line under the headline should say what the product is and who it is for, in 8–35 words.',
    fix: 'Add one sentence under the headline: what it is, who it is for, what they get.',
    sources: 'NN/g (value proposition in the first screen); Stripe hero pattern',
    run: (c) => {
      const h = heroWords(c);
      if (!h) {
        return NA;
      }
      const n = words(h.sub).length;
      return pass(n === 0 ? 1 : n < 4 ? 0.5 : n > 45 ? 0.6 : 0, `subline has ${n} words (target 6–35)`, sel(h.h));
    }
  },
  {
    id: 'copy-cta-labels',
    category: 'copy',
    title: 'Action labels are concrete verbs',
    max: 3,
    why: '"Learn more" and "Click here" say nothing about what happens; "Start building", "Book a demo" and "Get the app" do.',
    fix: 'Name the outcome in the label.',
    sources: 'NN/g (link and button labels: informative, specific); Polaris button content; Refactoring UI',
    run: (c) => {
      const b = buttons(c.nodes).filter((n) => n.rect.top < c.viewportH * 1.5 && !inChrome(n) && emphasis(n) >= 1);
      if (!b.length) {
        return NA;
      }
      const labels = b.map((n) => labelOf(n).toLowerCase().replace(/[→↗›>]+/g, '').trim()).filter(Boolean);
      const generic = labels.filter((l) => GENERIC_CTA.has(l)).length + labels.filter((l) => HALF_GENERIC_CTA.has(l)).length * 0.5;
      const share = labels.length ? generic / labels.length : 0;
      return pass(share > 0.5 ? (share - 0.5) / 0.5 : 0, `${Math.round(share * 100)}% of ${labels.length} actions have generic labels: ${labels.slice(0, 4).map((l) => `"${l}"`).join(', ')}`, sel(b[0]));
    }
  },
  {
    id: 'copy-readability',
    category: 'copy',
    title: 'Plain, readable sentences',
    max: 5,
    why: 'Marketing copy should read at Flesch 50 or above, with sentences under about 22 words.',
    fix: 'Shorten sentences and replace long words.',
    sources: 'NN/g (plain language, 8th-grade reading level); GOV.UK (write for a reading age of 9)',
    run: (c) => {
      const f = flesch(bodyCopy(c));
      if (!f) {
        return NA;
      }
      const bad = f.ease < 40 ? Math.min(1, (40 - f.ease) / 30) : f.sentence > 24 ? Math.min(1, (f.sentence - 24) / 12) : 0;
      return pass(bad, `Flesch reading ease ${Math.round(f.ease)} (target ≥40), ${Math.round(f.sentence)} words per sentence (target ≤24)`, 'body copy');
    }
  },
  {
    id: 'copy-jargon',
    category: 'copy',
    title: 'Low jargon density',
    max: 4,
    why: 'More than 1.5% of the page words being buzzwords reads as filler.',
    fix: 'Replace buzzwords with the specific thing.',
    sources: 'NN/g (avoid marketese); Refactoring UI',
    run: (c) => {
      const t = c.nodes.filter((n) => n.textChars > 0 && !inChrome(n)).map((n) => Array.from(n.el.childNodes).filter((x) => x.nodeType === 3).map((x) => x.textContent ?? '').join(' ')).join(' ');
      const total = words(t).length;
      const hits = t.match(BUZZ) ?? [];
      BUZZ.lastIndex = 0;
      const share = total ? hits.length / total : 0;
      return total < 80 ? NA : pass(share > 0.015 ? Math.min(1, (share - 0.015) / 0.02) : 0, `${hits.length} buzzwords in ${total} words (${(share * 100).toFixed(1)}%): ${[...new Set(hits.map((h) => h.toLowerCase()))].slice(0, 4).join(', ')}`, 'body copy');
    }
  },
  {
    id: 'copy-tone',
    category: 'copy',
    title: 'One headline style',
    max: 2,
    why: 'Mixing Title Case and sentence case headings within a page shows two authors.',
    fix: 'Pick sentence case or Title Case for all headings.',
    sources: 'GOV.UK (sentence case); Apple HIG writing (headline vs sentence style); Polaris content',
    run: (c) => {
      const hs = c.nodes.filter((n) => HEADING.test(n.tag) && words(n.el.textContent ?? '').length >= 3 && n.cs.textTransform === 'none' && !inChrome(n));
      if (hs.length < 4) {
        return NA;
      }
      const isTitle = (t: string) => {
        const w = words(t).filter((x) => /^[A-Za-z]/.test(x) && x.length > 3);
        return w.length >= 2 && w.filter((x) => /^[A-Z]/.test(x)).length / w.length >= 0.8;
      };
      const share = hs.filter((n) => isTitle(n.el.textContent ?? '')).length / hs.length;
      return pass(share > 0.25 && share < 0.75 ? 1 : 0, `${Math.round(share * 100)}% of ${hs.length} headings are Title Case, the rest sentence case`, sel(hs[0]));
    }
  },
  {
    id: 'copy-proof',
    category: 'copy',
    title: 'Numbers or named proof on the page',
    max: 4,
    why: 'Specific figures (users, percent, speed, money) and named customers are the most believable copy.',
    fix: 'Add two concrete numbers or named customers in the first three screens.',
    sources: 'NN/g (credibility: specifics and proof); Stripe and Linear lead with numbers',
    run: (c) => {
      const t = c.nodes.filter((n) => n.textChars > 0 && n.rect.top < c.viewportH * 4).map((n) => Array.from(n.el.childNodes).filter((x) => x.nodeType === 3).map((x) => x.textContent ?? '').join(' ')).join(' | ');
      const hits = t.match(PROOF) ?? [];
      PROOF.lastIndex = 0;
      if (words(t).length < 60) {
        return NA;
      }
      return pass(hits.length >= 1 ? 0 : 1, `${hits.length} numeric proof points in the first four screens`, 'document');
    }
  },
  {
    id: 'copy-shouting',
    category: 'copy',
    title: 'No shouting',
    max: 2,
    why: 'Exclamation marks in headings and long all-caps text read as hype.',
    fix: 'Use plain punctuation and sentence case.',
    sources: 'NN/g (avoid hype); GOV.UK (do not use exclamation marks); Polaris content',
    run: (c) => {
      const hs = c.nodes.filter((n) => HEADING.test(n.tag) && n.textChars > 0);
      const loud = hs.filter((n) => /!/.test(n.el.textContent ?? '') || ((n.el.textContent ?? '').length > 12 && n.el.textContent === (n.el.textContent ?? '').toUpperCase() && /[A-Z]{4}/.test(n.el.textContent ?? '')));
      return pass(loud.length >= 2 ? Math.min(1, loud.length / 4) : 0, `${loud.length} headings with "!" or all caps`, loud[0] ? sel(loud[0]) : 'headings');
    }
  }
];

registerRules(LAYOUT_DEFS);
registerRules(FOOTER_DEFS);
void PAGE_WORDS;
void median;
