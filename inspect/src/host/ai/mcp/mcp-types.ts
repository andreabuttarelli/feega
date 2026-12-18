export enum McpTransport {
  Stdio = 'stdio',
  Http = 'http',
  Sse = 'sse'
}

export type ParsedMcp = { name: string; transport: McpTransport; command: string; args: string[]; env: Record<string, string>; url: string; headers: Record<string, string> };

export enum McpScope {
  Project = 'project',
  Local = 'local',
  User = 'user'
}

export type McpEntry = ParsedMcp & { source: string; scope: McpScope };

export type McpApprovals = { enabled: string[]; disabled: string[]; disabledUser: string[]; all: boolean };

export enum McpStatus {
  Passed = 'added by Feega',
  ReadByAgent = 'read by the agent',
  NeedsApproval = 'needs approval',
  Disabled = 'disabled'
}

export type McpRow = { name: string; transport: McpTransport; source: string; scope: McpScope; status: McpStatus };
