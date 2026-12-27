import type { Snippet } from 'svelte';

export type HomeChat = { send: (text: string) => boolean; face: (() => void) | null; head: Snippet; quiet: boolean; settling: boolean; agent?: string | null; onprovider?: (id: string) => void };
