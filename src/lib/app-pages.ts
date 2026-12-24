const ROOTS = ['/app', '/s', '/studio'];
const HOLDS_WORK = ['/app/p', '/studio'];

const under = (roots: string[], path: string) => roots.some((root) => path === root || path.startsWith(`${root}/`));

export const isAppPage = (path: string): boolean => under(ROOTS, path);

export const holdsWork = (path: string): boolean => under(HOLDS_WORK, path);
