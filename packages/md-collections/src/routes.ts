import { clean } from './paths';

const ROUTE_ROOTS = /(^|.*\/)(src\/pages|src\/routes|src\/app|pages|app)\//;
const PAGE_FILE = /\/(\+page|page|index|\[[.\w]+\])\.(astro|svelte|vue|tsx|jsx|ts|js|md|mdx)$|\/\[[.\w]+\]\.(astro|svelte|vue|tsx|jsx|ts|js)$/;
const DYNAMIC = /^\[\.{0,3}\w+\]$/;
const GROUP = /^\(.*\)$/;

const segmentsOf = (path: string): string[] | null => {
  const root = ROUTE_ROOTS.exec(path);
  if (!root) {
    return null;
  }
  const tail = path.slice(root[0].length);
  if (!PAGE_FILE.test(`/${tail}`)) {
    return null;
  }
  const file = tail.split('/').pop()!;
  const dirs = tail.split('/').slice(0, -1).filter((one) => !GROUP.test(one));
  const own = DYNAMIC.test(file.replace(/\.\w+$/, '')) ? [file.replace(/\.\w+$/, '')] : [];

  return [...dirs, ...own];
};

const fileRoute = (dir: string): string | null => {
  const root = ROUTE_ROOTS.exec(`${dir}/`);
  const rest = root ? `${dir}/`.slice(root[0].length).replace(/\/$/, '') : '';

  return rest ? `/${rest.split('/').filter((one) => !GROUP.test(one)).join('/')}/{slug}` : null;
};

export function routeTemplate(paths: string[], name: string, dir = ''): string | null {
  const own = fileRoute(dir);
  if (own) {
    return own;
  }
  const known = clean(name).split('/').pop()!.toLowerCase();

  for (const path of paths) {
    const segments = segmentsOf(path);
    const last = segments?.[segments.length - 1];
    if (!segments || !last || !DYNAMIC.test(last)) {
      continue;
    }
    const fixed = segments.slice(0, -1);
    if (fixed.some((segment) => segment.toLowerCase() === known)) {
      return `/${[...fixed, '{slug}'].join('/')}`;
    }
  }

  return null;
}
