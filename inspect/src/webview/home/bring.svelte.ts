import type { AskedBring } from './bring';

export const bringing = $state<{ kind: AskedBring | null; url: string }>({ kind: null, url: '' });

export const openBring = (kind: AskedBring, url = '') => Object.assign(bringing, { kind, url });

export const closeBring = () => Object.assign(bringing, { kind: null, url: '' });
