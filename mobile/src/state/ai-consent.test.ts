import { describe, expect, it } from 'vitest';
import { RunsOn, consentCopy, consentNeeded, granting, parseGranted, withdrawing } from './ai-consent';

describe('consentNeeded', () => {
  it('asks before the first message to an agent', () => {
    expect(consentNeeded({ provider: 'claude', granted: [] })).toBe(true);
  });

  it('asks once per agent', () => {
    expect(consentNeeded({ provider: 'claude', granted: ['claude'] })).toBe(false);
    expect(consentNeeded({ provider: 'codex', granted: ['claude'] })).toBe(true);
  });

});

describe('consentCopy', () => {
  it('names the agent and the company that receives the messages', () => {
    expect(consentCopy('claude').body).toContain('Claude Code on your computer sends your messages and pictures to Anthropic');
  });

  it('says plainly when the company is not known', () => {
    expect(consentCopy('mystery').body).toContain('We do not know which company');
  });
});

describe('the granted list', () => {
  it('keeps what was allowed and drops what was withdrawn', () => {
    expect(granting(['claude'], 'codex')).toEqual(['claude', 'codex']);
    expect(granting(['claude'], 'claude')).toEqual(['claude']);
    expect(withdrawing(['claude', 'codex'], 'claude')).toEqual(['codex']);
  });

  it('reads a damaged value as nothing allowed', () => {
    expect(parseGranted(null)).toEqual([]);
    expect(parseGranted('{oops')).toEqual([]);
    expect(parseGranted('["claude",3]')).toEqual(['claude']);
  });

  it('says an own account used in Feega Cloud is not on the computer', () => {
    const { body } = consentCopy('claude', RunsOn.Cloud);

    expect(body).toContain('Anthropic');
    expect(body).not.toContain('your computer');
  });

  it('never says Feega Cloud runs on the computer', () => {
    expect(consentCopy('feega').title).toBe('Send your messages to Feega Cloud?');
    expect(consentCopy('feega').body).not.toContain('your computer');
  });
});
