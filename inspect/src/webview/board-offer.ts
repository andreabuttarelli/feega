import type { Board } from '../../../packages/boards/src/model';

export type Offer = { line: string; asks: string[] };

export const MOVING_PICTURE = 'data-feega-shader';

const COLOUR = /data-colour-([12])="([^"<>;{}]+)"/g;

export function sheetOf(content: string): string | null {
  const [ground, main] = [...content.matchAll(COLOUR)].sort(([, a], [, b]) => Number(a) - Number(b)).map(([, , value]) => value);

  return content.includes(MOVING_PICTURE) && ground && main ? `radial-gradient(circle at 50% 38%, color-mix(in srgb, ${main} 45%, ${ground}), ${ground} 58%)` : null;
}

const PRICING = '/pricing';
const LEGAL = /privacy|terms|cookie|legal|login|sign/i;
const PLAIN = /^\/[a-z][a-z-]*$/i;

function pageFor(routes: string[]): string | null {
  const plain = routes.filter((route) => PLAIN.test(route) && !LEGAL.test(route));
  const route = plain.find((one) => one === PRICING) ?? plain[0];

  return route ? route.slice(1).replace(/-/g, ' ') : null;
}

export function postAsks(routes: string[]): string[] {
  const page = pageFor(routes);

  return ['Try other colours on the posts', page ? `Make a post for the ${page} page` : 'Make one more post'];
}

export function boardOffer(board: Board | undefined, routes: string[]): Offer | null {
  const posts = board?.items.filter((one) => one.content.includes(MOVING_PICTURE)).length ?? 0;
  if (!board || posts === 0) {
    return null;
  }

  return { line: `${board.title} has ${posts === 1 ? 'one post' : `${posts} posts`} in your words and colours. Double click a title to rewrite it, or ask me.`, asks: postAsks(routes) };
}
