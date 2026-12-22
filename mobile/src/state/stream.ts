import type { Block } from '../markdown';

export const sameBlock = (a: Block | undefined, b: Block | undefined): boolean => JSON.stringify(a) === JSON.stringify(b);
