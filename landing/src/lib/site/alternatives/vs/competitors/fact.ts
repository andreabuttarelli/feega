import type { Fact } from '../build';

export const fact = (text: string, label: string, href: string): Fact => ({ text, source: { label, href } });

export const NOT_STATED = 'Not stated on the pages we read';
