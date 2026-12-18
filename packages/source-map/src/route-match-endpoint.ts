import { existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { ViteDevServer } from 'vite';

export const MATCH_ROUTE = '/__feega/route-match';

const OK = 200;
const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const PARAMS_DIR = 'src/params';
const EXTENSIONS = ['.ts', '.js', '.mjs'];
const MATCHER_NAME = /^[\w-]+$/;

type Matcher = (value: string) => unknown;

const fileOf = (root: string, name: string): string | null => EXTENSIONS.map((extension) => join(root, PARAMS_DIR, `${name}${extension}`)).find((path) => existsSync(path)) ?? null;

function reply(res: ServerResponse, status: number, body: object) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

export function routeMatch(server: ViteDevServer, root: () => string) {
  async function handle(req: IncomingMessage, res: ServerResponse) {
    const query = new URL(req.url ?? '/', 'http://localhost').searchParams;
    const name = query.get('matcher') ?? '';
    const value = query.get('value');
    if (!MATCHER_NAME.test(name) || value === null) {
      reply(res, BAD_REQUEST, { match: false });
      return;
    }
    const file = fileOf(root(), name);
    if (file === null) {
      reply(res, NOT_FOUND, { match: false });
      return;
    }
    const loaded = await server.ssrLoadModule(file);
    reply(res, OK, { match: Boolean((loaded.match as Matcher)(value)) });
  }

  server.middlewares.use(MATCH_ROUTE, (req, res, next) => void handle(req, res).catch(next));
}
