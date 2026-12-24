import type { Snippet } from 'svelte';

export const tabActions: { share: Snippet | null; publish: Snippet | null } = $state({ share: null, publish: null });
