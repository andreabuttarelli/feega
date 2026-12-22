import { describe, expect, it } from 'vitest';
import { AgentErrorClass, agentErrorClass, agentErrorText } from './agent-error';

const CASES: [string, AgentErrorClass][] = [
  ['spawn claude ENOENT', AgentErrorClass.NotInstalled],
  ['command not found: codex', AgentErrorClass.NotInstalled],
  ['Claude Code is not installed. Install it', AgentErrorClass.NotInstalled],
  ['Please run /login', AgentErrorClass.NotLoggedIn],
  ['API Error: 402 {"error":{"type":"insufficient_credits","message":"Out of Feega credits. Buy more at https://oh.feega.app/app/settings/billing"}}', AgentErrorClass.OutOfCredits],
  ['Out of Feega credits', AgentErrorClass.OutOfCredits],
  ['Claude Code is not signed in. Run `claude`', AgentErrorClass.NotLoggedIn],
  ['Not authenticated. Run codex login', AgentErrorClass.NotLoggedIn],
  ['Request failed with status 401 Unauthorized', AgentErrorClass.NotLoggedIn],
  ['Authentication required', AgentErrorClass.NotLoggedIn],
  ['HTTP 429 Too Many Requests', AgentErrorClass.RateLimited],
  ['You exceeded your current quota', AgentErrorClass.RateLimited],
  ['Claude usage limit reached', AgentErrorClass.RateLimited],
  ["You've hit your weekly limit · resets 6am (Europe/Rome)", AgentErrorClass.RateLimited],
  ['context length exceeded', AgentErrorClass.ContextLimit],
  ['prompt is too long', AgentErrorClass.ContextLimit],
  ['maximum tokens reached', AgentErrorClass.ContextLimit],
  ['auto-compact failed', AgentErrorClass.ContextLimit],
  ['auto-compact completed', AgentErrorClass.Failed],
  ['request timed out', AgentErrorClass.Timeout],
  ['ETIMEDOUT', AgentErrorClass.Timeout],
  ['spawn EACCES', AgentErrorClass.SpawnFailed],
  ['spawn EPERM', AgentErrorClass.SpawnFailed],
  ['Invalid JSON-RPC message', AgentErrorClass.Protocol],
  ['ACP initialize handshake failed', AgentErrorClass.Protocol],
  ['Unexpected token < in JSON at position 0', AgentErrorClass.Protocol],
  ['the agent exited (1)', AgentErrorClass.Crashed],
  ['the agent exited (null)', AgentErrorClass.Crashed],
  ['getaddrinfo ENOTFOUND api.anthropic.com', AgentErrorClass.Network],
  ['ECONNRESET', AgentErrorClass.Network],
  ['fetch failed', AgentErrorClass.Network],
  ['something odd in /Users/me/secret.ts', AgentErrorClass.Failed]
];

describe('agentErrorClass', () => {
  it.each(CASES)('classifies %j as %s', (reason, expected) => {
    expect(agentErrorClass(reason)).toBe(expected);
  });

  it('only ever returns a fixed identifier', () => {
    for (const [reason] of CASES) {
      expect(agentErrorClass(reason)).toMatch(/^agent_[a-z_]+$/);
    }
  });
});

describe('agentErrorText', () => {
  const agent = { label: 'Claude Code', install: 'npm i -g @anthropic-ai/claude-code', login: 'run `claude`, then /login' };

  it('names the command that installs a missing agent', () => {
    expect(agentErrorText(AgentErrorClass.NotInstalled, 'spawn claude ENOENT', agent)).toBe('Claude Code is not installed. Install it with `npm i -g @anthropic-ai/claude-code`, then try again.');
  });

  it('names the step that signs a logged out agent in', () => {
    expect(agentErrorText(AgentErrorClass.NotLoggedIn, '401', agent)).toBe('Claude Code is not signed in. Run `claude`, then /login, then try again.');
  });

  it('names the first stderr line of a crashed agent', () => {
    expect(agentErrorText(AgentErrorClass.Crashed, 'the agent exited (1): Unknown arguments: acp', agent)).toBe('Claude Code exited: Unknown arguments: acp');
  });

  it('names the signal of an agent that was killed', () => {
    expect(agentErrorText(AgentErrorClass.Crashed, 'the agent exited (SIGKILL)', agent)).toBe('Claude Code was killed by SIGKILL.');
  });

  it('names the exit code of a crashed agent that said nothing', () => {
    expect(agentErrorText(AgentErrorClass.Crashed, 'the agent exited (1)', agent)).toBe('Claude Code exited with code 1.');
  });

  it('tells the user to buy credits, never to sign in again, when Feega is out of credits', () => {
    expect(agentErrorText(AgentErrorClass.OutOfCredits, 'Out of Feega credits', agent)).toBe('Out of Feega credits. Buy more to continue. Your message is kept.');
  });

  it('keeps the original reason for every other class', () => {
    expect(agentErrorText(AgentErrorClass.Failed, 'odd thing', agent)).toBe('odd thing');
  });

  it('asks the user to switch provider when rate limited', () => {
    expect(agentErrorText(AgentErrorClass.RateLimited, "You've hit your weekly limit", agent)).toBe(
      "Claude Code reached its usage limit (You've hit your weekly limit). Switch to another provider to continue."
    );
  });
});
