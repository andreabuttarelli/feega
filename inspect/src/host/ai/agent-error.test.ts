import { describe, expect, it } from 'vitest';
import { AgentErrorClass, agentErrorClass, agentErrorText } from './agent-error';
import { errorView } from '../../webview/error-line';

const HELP = { label: 'Claude Code', install: 'npm i -g claude', login: 'run claude and sign in' };
const textOf = (reason: string) => agentErrorText(agentErrorClass(reason), reason, HELP);

describe('what a person reads when the agent fails', () => {
  it.each([
    ['getaddrinfo ENOTFOUND api.anthropic.com', 'could not reach the network'],
    ['401 unauthorized', 'is not signed in'],
    ['429 rate limit exceeded', 'usage limit'],
    ['request timed out', 'took too long'],
    ['prompt is too long', 'too long for this chat'],
    ['something nobody planned for', 'could not answer']
  ])('says the cause of "%s" in one short sentence with one action', (reason, cause) => {
    const view = errorView(textOf(reason));

    expect(view.short).toContain(cause);
    expect(view.short.length).toBeLessThan(120);
    expect(view.short).toMatch(/try again|switch|sign in|new chat/i);
  });

  it('keeps the original reason behind details', () => {
    const view = errorView(textOf('something nobody planned for'));

    expect(view.details).toContain('something nobody planned for');
  });

  it('classifies an unknown failure as failed', () => {
    expect(agentErrorClass('???')).toBe(AgentErrorClass.Failed);
  });
});
