import type { DesignLink } from './design-link';
import type { ImportSource } from './import-sources';

export const bring = $state<{ open: (source: ImportSource) => void; link: (link: DesignLink, ids?: string[]) => void }>({ open: () => undefined, link: () => undefined });
