export enum Who {
  You = 'you',
  Feego = 'Feego',
  Agent = 'another agent',
  Outside = 'outside Feega'
}

export enum Lang {
  En = 'en',
  It = 'it'
}

export type EditFacts = { prop: string; value: string; was?: string; selector?: string };

const NOUNS: [RegExp, Record<Lang, string>][] = [
  [/^h[1-6]\b/, { [Lang.En]: 'title', [Lang.It]: 'titolo' }],
  [/^button\b|\.btn\b|\bbutton\b/, { [Lang.En]: 'button', [Lang.It]: 'pulsante' }],
  [/^a\b/, { [Lang.En]: 'link', [Lang.It]: 'link' }],
  [/^img\b/, { [Lang.En]: 'image', [Lang.It]: 'immagine' }],
  [/^(p|span|li)\b/, { [Lang.En]: 'text', [Lang.It]: 'testo' }]
];

const GENERIC: Record<Lang, string> = { [Lang.En]: 'element', [Lang.It]: 'elemento' };

type Phrase = (noun: string, grew: boolean | null) => Record<Lang, string>;

const PHRASES: Record<string, Phrase> = {
  'font-size': (noun, grew) => ({ [Lang.En]: `${noun} ${grew === false ? 'smaller' : 'bigger'}`, [Lang.It]: `${noun} ${grew === false ? 'più piccolo' : 'più grande'}` }),
  color: (noun) => ({ [Lang.En]: `${noun} colour`, [Lang.It]: `colore ${noun}` }),
  background: (noun) => ({ [Lang.En]: `${noun} background`, [Lang.It]: `sfondo ${noun}` }),
  'background-color': (noun) => ({ [Lang.En]: `${noun} background`, [Lang.It]: `sfondo ${noun}` }),
  'border-radius': (noun, grew) => ({ [Lang.En]: `${noun} ${grew === false ? 'sharper' : 'rounder'}`, [Lang.It]: `${noun} ${grew === false ? 'più netto' : 'più tondo'}` }),
  padding: (noun) => ({ [Lang.En]: `${noun} spacing`, [Lang.It]: `spazio ${noun}` }),
  gap: (noun) => ({ [Lang.En]: `${noun} spacing`, [Lang.It]: `spazio ${noun}` }),
  'font-weight': (noun) => ({ [Lang.En]: `${noun} weight`, [Lang.It]: `peso ${noun}` }),
  text: (noun) => ({ [Lang.En]: `${noun} words`, [Lang.It]: `parole ${noun}` }),
  src: (noun) => ({ [Lang.En]: `${noun} swapped`, [Lang.It]: `${noun} cambiata` })
};

const numberOf = (text: string | undefined): number | null => {
  const found = text?.match(/-?\d+(\.\d+)?/);

  return found ? Number(found[0]) : null;
};

const nounOf = (selector: string | undefined, lang: Lang): string => NOUNS.find(([pattern]) => pattern.test(selector ?? ''))?.[1][lang] ?? GENERIC[lang];

export function editTitle(facts: EditFacts, lang: Lang = Lang.En): string | null {
  const phrase = PHRASES[facts.prop];
  if (!phrase) {
    return null;
  }
  const now = numberOf(facts.value);
  const before = numberOf(facts.was);
  const grew = now !== null && before !== null ? now >= before : null;
  const words = phrase(nounOf(facts.selector, lang), grew)[lang];

  return words.charAt(0).toUpperCase() + words.slice(1);
}

const PLAIN: Record<Lang, { page: (name: string) => string; pages: (count: number) => string; files: (count: number) => string }> = {
  [Lang.En]: { page: (name) => `Changes on ${name}`, pages: (count) => `Changes on ${count} pages`, files: (count) => `Changes in ${count} places` },
  [Lang.It]: { page: (name) => `Modifiche a ${name}`, pages: (count) => `Modifiche a ${count} pagine`, files: (count) => `Modifiche in ${count} punti` }
};

const pageName = (route: string, lang: Lang): string => (route === '/' ? (lang === Lang.It ? 'la home' : 'the home page') : route.replace(/^\//, '').split('/').pop()!.replace(/[-_]/g, ' '));

export function plainTitle(pages: string[], files: string[], lang: Lang = Lang.En): string {
  const words = PLAIN[lang];
  if (pages.length === 1) {
    return words.page(pageName(pages[0], lang));
  }

  return pages.length > 1 ? words.pages(pages.length) : words.files(Math.max(1, files.length));
}
