import { connectsAt } from '../../../packages/chat-mirror/src';
import type { ConnectAction, Item } from '../transport/types';

export const cardsOf = (items: Item[]): Map<Item, ConnectAction[]> => new Map([...connectsAt<ConnectAction>(items)].map(([at, groups]) => [items[at], groups.flat()]));
