import { SourceKind, type Row, type SourceSpec } from './data-model';
import type { Env } from './env-file';
import { at, rowsOf } from './json-rows';
import { NeedsSecret } from './needs-secret';
import { secretAsk, secretNames, type SecretGate } from './secret-gate';

type Http = Extract<SourceSpec, { kind: SourceKind.Http }>;

export type HttpReply = { status: number; text: string };
export type HttpPort = (url: string, headers: Record<string, string>, redirect: RequestRedirect) => Promise<HttpReply>;
export type HttpDeps = { env: Env; http: HttpPort; appUrl: string | null; secrets: Pick<SecretGate, 'allowed'> };

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
const WEB = /^https?:\/\//i;

export const realHttp: HttpPort = async (url, headers, redirect) => {
  const response = await fetch(url, { headers: { accept: 'application/json', ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS), redirect });
  const text = await response.text();

  return { status: response.status, text: text.slice(0, MAX_BYTES) };
};

function addressOf(url: string, appUrl: string | null): string {
  if (WEB.test(url)) {
    return url;
  }
  if (!url.startsWith('/')) {
    throw new Error(`The URL must start with / (the running app) or http(s)://, got "${url}"`);
  }
  if (!appUrl) {
    throw new Error('Your app is not running, so the app route cannot be reached');
  }

  return new URL(url, appUrl).toString();
}

const NETWORK_REASONS: Record<string, string> = {
  ECONNREFUSED: 'no answer',
  ConnectionRefused: 'no answer',
  ENOTFOUND: 'host not found'
};

type NetworkError = { code?: string; message: string; cause?: { code?: string; message?: string } };

function reasonOf(error: unknown): string {
  const { code, message, cause } = error as NetworkError;

  return NETWORK_REASONS[cause?.code ?? code ?? ''] ?? cause?.message ?? message;
}

export async function readHttp(spec: Http, { env, http, appUrl, secrets }: HttpDeps): Promise<Row[]> {
  const url = addressOf(env.fill(spec.url), appUrl);
  const names = [spec.url, ...Object.values(spec.headers)].flatMap(secretNames);
  const template = WEB.test(env.fill(spec.url)) ? spec.url : new URL(spec.url, appUrl!).toString();
  const ask = secretAsk(template, names, env, appUrl);
  if (ask && !secrets.allowed(ask.key)) {
    throw new NeedsSecret(ask);
  }
  const headers = Object.fromEntries(Object.entries(spec.headers).map(([name, value]) => [name, env.fill(value)]));
  const reply = await http(url, headers, names.length ? 'error' : 'follow').catch((error: unknown) => {
    throw new Error(`Could not reach ${url}: ${reasonOf(error)}`);
  });
  if (reply.status >= 400) {
    throw new Error(`HTTP ${reply.status} from ${url}`);
  }
  let json: unknown;
  try {
    json = JSON.parse(reply.text);
  } catch {
    throw new Error(`${url} did not return JSON`);
  }

  return rowsOf(at(json, spec.path));
}
