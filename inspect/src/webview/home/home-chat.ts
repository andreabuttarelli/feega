import type { Snippet } from 'svelte';
import type { FirstMessage } from './bring';

export type HeldFiles = Pick<FirstMessage, 'images' | 'files'>;

export type HomeChat = { send: (text: string, held: HeldFiles) => boolean; fresh: boolean; glows: boolean; face: (() => void) | null; rows?: readonly string[]; head: Snippet; quiet: boolean; settling: boolean; agent?: string | null; onprovider?: (id: string) => void };
