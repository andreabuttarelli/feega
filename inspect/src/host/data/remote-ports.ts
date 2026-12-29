import type { HttpMethod } from './remote-spec';
import type { Raw } from './spec-kit';

export type HttpRequest = { url: string; method: HttpMethod; headers: Record<string, string>; body?: string };
export type HttpReply = { status: number; text: string };

export type RemotePorts = {
  composio?: (tool: string, args: Raw) => Promise<unknown>;
  mcp?: (server: string, tool: string, args: Raw) => Promise<unknown>;
  http: (request: HttpRequest) => Promise<HttpReply>;
};

export type Secrets = { value: (name: string) => string; scrub: (text: string) => string };

export const NO_COMPOSIO = 'Connected apps are not available here. Sign in to Feega and connect the app in Connectors';
export const NO_MCP = 'MCP servers are not available here';
