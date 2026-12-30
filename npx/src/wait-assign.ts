import { randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

export const WAIT_ASSIGN_ENV = 'FEEGA_WAIT_ASSIGN';
export const ASSIGN_PATH = '/__feega/assign';
const REJOIN_KEY_FILE_ENV = 'FEEGA_REJOIN_KEY_FILE';

const HOST = '127.0.0.1';
const TOKEN_BYTES = 32;
const OWNER_ONLY = 0o600;
const BODY_MAX_BYTES = 65_536;
const BEARER = /^Bearer (\S+)$/;
const REQUIRED_KEYS: readonly string[] = ['FEEGA_SHARE_SID', 'FEEGA_SHARE_HOST_TOKEN', 'FEEGA_SHARE_URL', 'FEEGA_SHARE_EXPIRES_AT'];

enum Http {
  Ok = 200,
  BadRequest = 400,
  Unauthorized = 401,
  NotFound = 404,
  Conflict = 409
}

export type WaitAssignOpts = {
  env: NodeJS.ProcessEnv;
  port: number;
  onListening?: (port: number) => void;
};

type AssignResult = { port: number; close: () => Promise<void>; done: Promise<Record<string, string>> };

function writeKey(file: string): string {
  const token = randomBytes(TOKEN_BYTES).toString('hex');
  writeFileSync(file, `${token}\n`, { mode: OWNER_ONLY });
  chmodSync(file, OWNER_ONLY);

  return token;
}

function sameToken(given: string | null, expected: string): boolean {
  if (given === null || given.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

async function readBody(request: IncomingMessage): Promise<string | null> {
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (text.length > BODY_MAX_BYTES) {
      return null;
    }
  }

  return text;
}

function parseEnv(text: string | null): Record<string, string> | null {
  try {
    const body = JSON.parse(text ?? '') as { env?: unknown };
    if (!body || typeof body.env !== 'object' || body.env === null || Array.isArray(body.env)) {
      return null;
    }

    const entries = Object.entries(body.env as Record<string, unknown>);
    if (!entries.every(([key, value]) => key !== '' && typeof value === 'string')) {
      return null;
    }

    const map = Object.fromEntries(entries as [string, string][]);
    if (!REQUIRED_KEYS.every((key) => Boolean(map[key]))) {
      return null;
    }

    return map;
  } catch {
    return null;
  }
}

function send(response: ServerResponse, status: Http): void {
  response.writeHead(status).end();
}

export async function startWaitAssign({ env, port, onListening }: WaitAssignOpts): Promise<AssignResult> {
  const keyFile = env[REJOIN_KEY_FILE_ENV];
  if (!keyFile) {
    throw new Error(`wait-assign: ${REJOIN_KEY_FILE_ENV} is required`);
  }

  const token = writeKey(keyFile);
  let assigned = false;
  let resolveDone!: (applied: Record<string, string>) => void;
  const done = new Promise<Record<string, string>>((resolve) => {
    resolveDone = resolve;
  });

  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://x').pathname;
    if (request.method !== 'POST' || pathname !== ASSIGN_PATH) {
      send(response, Http.NotFound);
      return;
    }

    const given = request.headers.authorization?.match(BEARER)?.[1] ?? null;
    if (!sameToken(given, token)) {
      send(response, Http.Unauthorized);
      return;
    }

    if (assigned) {
      send(response, Http.Conflict);
      return;
    }

    const parsed = parseEnv(await readBody(request));
    if (!parsed) {
      send(response, Http.BadRequest);
      return;
    }

    if (assigned) {
      send(response, Http.Conflict);
      return;
    }

    assigned = true;
    for (const [key, value] of Object.entries(parsed)) {
      env[key] = value;
    }
    writeKey(keyFile);
    response.once('close', () => resolveDone(parsed));
    response.setHeader('connection', 'close');
    send(response, Http.Ok);
  });

  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(port, HOST, resolve));
  const bound = (server.address() as { port: number }).port;
  onListening?.(bound);

  const close = () =>
    new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });

  return { port: bound, close, done };
}

export async function waitForAssign(opts: WaitAssignOpts): Promise<Record<string, string>> {
  const waiting = await startWaitAssign(opts);
  const applied = await waiting.done;
  await waiting.close();

  return applied;
}
