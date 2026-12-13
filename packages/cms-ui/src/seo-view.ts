import { Origin, SeoKey, type Seo } from '@feega/site-text/seo/index';

export enum Hint {
  Empty = 'empty',
  Good = 'good',
  Long = 'long'
}

export const LIMITS: Partial<Record<SeoKey, number>> = { [SeoKey.Title]: 60, [SeoKey.Description]: 155 };

const ELLIPSIS = '…';
const UNTITLED = 'Untitled page';
const SEPARATOR = ' › ';

export function hintOf(key: SeoKey, value: string): { state: Hint; count: number; limit: number | null } {
  const limit = LIMITS[key] ?? null;
  const count = value.length;
  if (!count) {
    return { state: Hint.Empty, count, limit };
  }

  return { state: limit !== null && count > limit ? Hint.Long : Hint.Good, count, limit };
}

const cut = (text: string, limit: number) => (text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}${ELLIPSIS}` : text);

export type Result = { site: string; crumb: string; title: string; description: string };

export function hostOf(origin: string): string {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

export function resultOf(origin: string, route: string, title: string, description: string): Result {
  const host = hostOf(origin);
  const segments = route.split('/').filter(Boolean);

  return { site: host, crumb: [host, ...segments].join(SEPARATOR), title: cut(title || UNTITLED, LIMITS[SeoKey.Title]!), description: cut(description, LIMITS[SeoKey.Description]!) };
}

export type Card = { host: string; title: string; description: string; image: string };

export function addressOf(src: string, base: string): string {
  if (!src || /^(?:https?:|data:|blob:)/.test(src)) {
    return src;
  }

  return `${base.replace(/\/$/, '')}/${src.replace(/^\//, '')}`;
}

export function cardOf(origin: string, base: string, title: string, description: string, image: string): Card {
  return { host: hostOf(origin).toUpperCase(), title: title || UNTITLED, description, image: addressOf(image, base) };
}

export enum Network {
  Google = 'google',
  X = 'x',
  LinkedIn = 'linkedin',
  Facebook = 'facebook',
  Messages = 'messages',
  Slack = 'slack'
}

export const NETWORKS = Object.values(Network);

export const NETWORK_LABEL: Record<Network, string> = {
  [Network.Google]: 'Google',
  [Network.X]: 'X',
  [Network.LinkedIn]: 'LinkedIn',
  [Network.Facebook]: 'Facebook',
  [Network.Messages]: 'WhatsApp, iMessage',
  [Network.Slack]: 'Slack, Discord'
};

type Shape = { ratio: number; titleLimit: number; descriptionLimit: number; host: (host: string) => string };

const LARGE_RATIO = 1.91;

const SHAPES: Record<Exclude<Network, Network.Google>, Shape> = {
  [Network.X]: { ratio: 2, titleLimit: 70, descriptionLimit: 125, host: (host) => `From ${host}` },
  [Network.LinkedIn]: { ratio: LARGE_RATIO, titleLimit: 70, descriptionLimit: 0, host: (host) => host },
  [Network.Facebook]: { ratio: LARGE_RATIO, titleLimit: 88, descriptionLimit: 110, host: (host) => host.toUpperCase() },
  [Network.Messages]: { ratio: LARGE_RATIO, titleLimit: 80, descriptionLimit: 160, host: (host) => host },
  [Network.Slack]: { ratio: LARGE_RATIO, titleLimit: 80, descriptionLimit: 300, host: (host) => host }
};

export type NetworkCard = { host: string; title: string; description: string; image: string; ratio: number; video: boolean };

export type CardInput = { origin: string; base: string; title: string; description: string; image: string; video: string };

export function networkCardOf(network: Exclude<Network, Network.Google>, input: CardInput): NetworkCard {
  const shape = SHAPES[network];

  return {
    host: shape.host(hostOf(input.origin)),
    title: cut(input.title || UNTITLED, shape.titleLimit),
    description: shape.descriptionLimit ? cut(input.description, shape.descriptionLimit) : '',
    image: addressOf(input.image, input.base),
    ratio: shape.ratio,
    video: input.video !== ''
  };
}

export type Rendered = Partial<Record<SeoKey, string>>;

export const RENDERED_KEY: Record<string, SeoKey> = {
  title: SeoKey.Title,
  description: SeoKey.Description,
  ogTitle: SeoKey.OgTitle,
  ogDescription: SeoKey.OgDescription,
  image: SeoKey.Image,
  video: SeoKey.Video,
  canonical: SeoKey.Canonical,
  noindex: SeoKey.Noindex
};

export const renderedOf = (head: Record<string, string>): Rendered => Object.fromEntries(Object.entries(RENDERED_KEY).map(([name, key]) => [key, head[name] ?? '']));

export const renderedInto = (seo: Seo | null, rendered: Rendered): Seo | null =>
  seo && { ...seo, fields: seo.fields.map((field) => (field.origin === Origin.Locked ? { ...field, value: rendered[field.key] ?? '' } : field)) };
