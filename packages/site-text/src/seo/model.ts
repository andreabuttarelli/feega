export enum SeoKey {
  Title = 'title',
  Description = 'description',
  OgTitle = 'ogTitle',
  OgDescription = 'ogDescription',
  Image = 'image',
  Video = 'video',
  Canonical = 'canonical',
  Noindex = 'noindex'
}

export enum State {
  Literal = 'literal',
  Dynamic = 'dynamic',
  Absent = 'absent'
}

export enum Origin {
  Page = 'page',
  Inherited = 'inherited',
  Absent = 'absent',
  Locked = 'locked',
  Traced = 'traced',
  Translated = 'translated'
}

export enum Framework {
  NextApp = 'next-app',
  NextPages = 'next-pages',
  SvelteKit = 'sveltekit',
  Astro = 'astro',
  Nuxt = 'nuxt',
  Html = 'html'
}

export const LOCKED_NOTE = 'Set by the developer';

export const NOINDEX_ON = 'true';

export type Reading = { value: string; state: State; expression?: string; at?: number };

export type Readings = Record<SeoKey, Reading>;

export type Changes = Partial<Record<SeoKey, string>>;

export type Wrote = { ok: true; text: string } | { ok: false; reason: string };

export interface Writer {
  read(text: string): Readings;
  write(text: string, changes: Changes): Wrote;
}

export const KEYS = Object.values(SeoKey);

export const absent = (): Readings => Object.fromEntries(KEYS.map((key) => [key, { value: '', state: State.Absent }])) as Readings;

export const REFUSED = {
  dynamic: 'This value is computed in code. Edit it there',
  client: 'This page is a client component, so it cannot export metadata',
  nowhere: 'No place to write this on the page',
  unwritable: 'This text cannot be written in that file'
} as const;
