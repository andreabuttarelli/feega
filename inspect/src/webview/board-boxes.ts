import { getContext, setContext } from 'svelte';
import type { Box, Item } from '../../../packages/boards/src/model';

export type BoxMap = Record<string, Box>;

const KEY = Symbol('board-boxes');

export const boxesOf = (items: { id: string }[]): BoxMap => Object.fromEntries(items.map((one) => [one.id, { x: (one as Item).x, y: (one as Item).y, w: (one as Item).w, h: (one as Item).h }]));

export const provideBoxes = (read: () => BoxMap): void => {
  setContext(KEY, read);
};

export const readBoxes = (): (() => BoxMap) => getContext<(() => BoxMap) | undefined>(KEY) ?? (() => ({}));
