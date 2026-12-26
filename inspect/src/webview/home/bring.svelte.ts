import type { BringKind } from './bring';

export const bringing = $state<{ kind: BringKind | null; url: string }>({ kind: null, url: '' });

export const openBring = (kind: BringKind, url = '') => Object.assign(bringing, { kind, url });

export const closeBring = () => Object.assign(bringing, { kind: null, url: '' });
