import { connectsAt } from '../../../packages/chat-mirror/src';
import type { ConnectAction, Item } from '../transport/types';

const SVG_LOGOS = 'https://logos.composio.dev/api/';

export type CardRow = { toolkit: string; name: string; logo: string; connected: boolean; known: boolean };

type Listed = { slug: string; name: string; logo: string | null; connected: boolean };

export const isDrawing = (url: string): boolean => url.startsWith(SVG_LOGOS) || /\.svg($|\?)/.test(url);

export const rowsOf = (asked: ConnectAction[], apps: Listed[] | undefined): CardRow[] =>
  asked.map(({ toolkit, label }) => {
    const app = apps?.find((one) => one.slug === toolkit);

    return { toolkit, name: app?.name ?? label, logo: app?.logo ?? `${SVG_LOGOS}${toolkit}`, connected: app?.connected ?? false, known: Boolean(app) };
  });

export const cardsOf = (items: Item[]): Map<Item, ConnectAction[]> => new Map([...connectsAt<ConnectAction>(items)].map(([at, groups]) => [items[at], groups.flat()]));
