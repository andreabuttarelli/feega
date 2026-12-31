import { networkReason } from './network-reason';
import { NO_COMPOSIO, NO_MCP, type RemotePorts, type Secrets } from './remote-ports';
import { HttpMethod, parseHttpUrl, type SecretHeaders } from './remote-spec';
import { BlockSourceKind, type Raw } from './spec-kit';

export type Call =
  | { kind: BlockSourceKind.Composio; tool: string; args?: Raw }
  | { kind: BlockSourceKind.Mcp; server: string; tool: string; args?: Raw }
  | { kind: BlockSourceKind.Http; url: string; method?: HttpMethod; body?: unknown; secrets?: SecretHeaders };

const HTTP_ERROR_FROM = 400;

export const hostOf = (url: string) => new URL(url).host;

export function headersOf(secrets: SecretHeaders | undefined, store: Secrets): Record<string, string> {
  return Object.fromEntries(
    Object.entries(secrets ?? {}).map(([header, { secret, prefix = '' }]) => {
      try {
        return [header, `${prefix}${store.value(secret)}`];
      } catch {
        throw new Error(`Missing secret ${secret}. Add it to .env or the team secrets`);
      }
    })
  );
}

async function viaComposio(call: Extract<Call, { kind: BlockSourceKind.Composio }>, ports: RemotePorts): Promise<unknown> {
  if (!ports.composio) {
    throw new Error(NO_COMPOSIO);
  }
  try {
    return await ports.composio(call.tool, call.args ?? {});
  } catch (error) {
    throw new Error(`${call.tool} failed: ${(error as Error).message}`);
  }
}

async function viaMcp(call: Extract<Call, { kind: BlockSourceKind.Mcp }>, ports: RemotePorts): Promise<unknown> {
  if (!ports.mcp) {
    throw new Error(NO_MCP);
  }
  try {
    return await ports.mcp(call.server, call.tool, call.args ?? {});
  } catch (error) {
    throw new Error(`${call.server}.${call.tool} failed: ${(error as Error).message}`);
  }
}

async function viaHttp(call: Extract<Call, { kind: BlockSourceKind.Http }>, ports: RemotePorts, store: Secrets): Promise<unknown> {
  const checked = parseHttpUrl(call.url, 'The address');
  if (!checked.ok) {
    throw new Error(checked.problem);
  }
  const host = hostOf(call.url);
  const method = call.method ?? HttpMethod.Get;
  const headers = headersOf(call.secrets, store);
  const body = call.body === undefined ? undefined : JSON.stringify(call.body);
  const reply = await ports
    .http({ url: call.url, method, headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers }, ...(body !== undefined && { body }) })
    .catch((error: unknown) => {
      throw new Error(`Could not reach ${host}: ${networkReason(error)}`);
    });
  if (reply.status >= HTTP_ERROR_FROM) {
    throw new Error(`HTTP ${reply.status} from ${host}`);
  }
  if (!reply.text) {
    return null;
  }
  try {
    return JSON.parse(reply.text);
  } catch {
    throw new Error(`${host} did not return JSON`);
  }
}

export async function callRemote(call: Call, ports: RemotePorts, store: Secrets): Promise<unknown> {
  try {
    if (call.kind === BlockSourceKind.Composio) {
      return await viaComposio(call, ports);
    }
    if (call.kind === BlockSourceKind.Mcp) {
      return await viaMcp(call, ports);
    }

    return await viaHttp(call, ports, store);
  } catch (error) {
    throw new Error(store.scrub((error as Error).message));
  }
}
