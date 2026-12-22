export enum AgentErrorClass {
  NotInstalled = 'agent_not_installed',
  OutOfCredits = 'agent_out_of_credits',
  NotLoggedIn = 'agent_not_logged_in',
  RateLimited = 'agent_rate_limited',
  ContextLimit = 'agent_context_limit',
  Timeout = 'agent_timeout',
  SpawnFailed = 'agent_spawn_failed',
  Protocol = 'agent_protocol',
  Crashed = 'agent_crashed',
  Network = 'agent_network',
  Failed = 'agent_failed'
}

const ROWS: [RegExp, AgentErrorClass][] = [
  [/ENOENT|command not found|not found in path|is not installed/i, AgentErrorClass.NotInstalled],
  [/out of feega credits|insufficient_credits/i, AgentErrorClass.OutOfCredits],
  [/\b401\b|unauthori[sz]ed|not (logged|signed) in|not authenticated|authentication (required|failed)|\/login|login required/i, AgentErrorClass.NotLoggedIn],
  [/\b429\b|rate.?limit|quota|usage limit|weekly limit|hit your .* limit|too many requests/i, AgentErrorClass.RateLimited],
  [/context (length|window|size)|prompt is too long|max(imum)? tokens|token limit|auto.?compact.*(fail|error)|failed to compact/i, AgentErrorClass.ContextLimit],
  [/ETIMEDOUT|timed? ?out|timeout/i, AgentErrorClass.Timeout],
  [/EACCES|EPERM|spawn \S+ E[A-Z]+/i, AgentErrorClass.SpawnFailed],
  [/the agent exited/i, AgentErrorClass.Crashed],
  [/json-?rpc|handshake|\bACP\b|unexpected token|invalid json|JSON at position/i, AgentErrorClass.Protocol],
  [/ENOTFOUND|ECONNRESET|ECONNREFUSED|EAI_AGAIN|network|fetch failed|socket hang up/i, AgentErrorClass.Network]
];

export const agentErrorClass = (reason: string): AgentErrorClass => ROWS.find(([pattern]) => pattern.test(reason))?.[1] ?? AgentErrorClass.Failed;

export type AgentHelp = { label: string; install: string; login: string };

const capitalized = (text: string): string => `${text[0].toUpperCase()}${text.slice(1)}`;

const EXITED = /^the agent exited \(([^)]*)\)(?:: (.+))?$/s;

const SIGNAL = /^SIG[A-Z0-9]+$/;

const crashed = (reason: string, { label }: AgentHelp): string => {
  const [, code, detail] = reason.match(EXITED) ?? [];
  if (code === undefined) {
    return reason;
  }
  if (SIGNAL.test(code)) {
    return `${label} was killed by ${code}.`;
  }
  return detail ? `${label} exited: ${detail}` : `${label} exited with code ${code}.`;
};

const TEXTS: Partial<Record<AgentErrorClass, (agent: AgentHelp) => string>> = {
  [AgentErrorClass.OutOfCredits]: () => 'Out of Feega credits. Buy more to continue. Your message is kept.',
  [AgentErrorClass.NotInstalled]: ({ label, install }) => `${label} is not installed. Install it with \`${install}\`, then try again.`,
  [AgentErrorClass.Network]: ({ label }) => `${label} could not reach the network. Check your connection, then try again.`,
  [AgentErrorClass.NotLoggedIn]: ({ label, login }) => `${label} is not signed in. ${capitalized(login)}, then try again.`
};

const REASONS: Partial<Record<AgentErrorClass, (reason: string, agent: AgentHelp) => string>> = {
  [AgentErrorClass.Crashed]: crashed,
  [AgentErrorClass.RateLimited]: (reason, { label }) => `${label} reached its usage limit (${reason}). Switch to another provider to continue.`
};

export const agentErrorText = (cls: AgentErrorClass, reason: string, agent: AgentHelp): string => TEXTS[cls]?.(agent) ?? REASONS[cls]?.(reason, agent) ?? reason;
