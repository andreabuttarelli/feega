import { describe, expect, it } from 'vitest';
import { ActionClass } from './action-class';
import { decide } from './decide';
import { Mode, allMode } from './policy-table';
import { TaintSource, taintOf, tainting } from './taint';

const tool = (kind: string, title = '', command?: string) => ({ kind, title, command });

describe('what taints a run', () => {
  it.each([
    [tool('fetch', 'WebFetch https://example.com'), TaintSource.Web],
    [tool('other', 'WebSearch'), TaintSource.Web],
    [tool('execute', 'curl', 'curl https://example.com'), TaintSource.Web],
    [tool('other', 'mcp__gmail__get_message'), TaintSource.Email],
    [tool('other', 'mcp__github__get_issue_comments'), TaintSource.GitHub],
    [tool('execute', 'gh', 'gh issue view 12'), TaintSource.GitHub],
    [tool('other', 'read webhook payload'), TaintSource.Webhook],
    [tool('other', 'mcp__firecrawl__scrape'), TaintSource.Scrape],
    [tool('other', 'mcp__feega__feega_penpot_board'), TaintSource.Design],
    [tool('other', 'feega_penpot_tokens'), TaintSource.Design],
    [tool('other', 'mcp__feega__feega_penpot'), TaintSource.Design]
  ])('%j is %s', (facts, source) => {
    expect(taintOf(facts)).toBe(source);
  });

  it.each([tool('read', 'Read a.ts'), tool('edit', 'Edit a.ts'), tool('execute', 'npm test', 'npm test'), tool('other', 'feega_look')])('does not taint on %j', (facts) => {
    expect(taintOf(facts)).toBeNull();
  });
});

describe('remembering the taint', () => {
  it('adds a source once', () => {
    expect(tainting([], TaintSource.Web)).toEqual([TaintSource.Web]);
    expect(tainting([TaintSource.Web], TaintSource.Web)).toEqual([TaintSource.Web]);
    expect(tainting([TaintSource.Web], TaintSource.Email)).toEqual([TaintSource.Web, TaintSource.Email]);
  });
});

describe('what a tainted run may not do alone', () => {
  const allowed = { table: allMode(Mode.Allow) };
  const sends = tool('other', 'composio GMAIL_SEND_EMAIL');
  const remembers = tool('other', 'mcp__memory__create_entities');
  const taint = [TaintSource.Email];

  it('sends and remembers on its own when nothing was read', () => {
    expect(decide(allowed, sends, []).mode).toBe(Mode.Allow);
    expect(decide(allowed, remembers, []).mode).toBe(Mode.Allow);
  });

  it('asks before sending or remembering once it read untrusted content', () => {
    const sending = decide(allowed, sends, taint);

    expect(sending.mode).toBe(Mode.Ask);
    expect(sending.reason).toMatch(/email/);
    expect(decide(allowed, remembers, taint).mode).toBe(Mode.Ask);
  });

  it('asks before the agent messages the user on Telegram once it read untrusted content', () => {
    const telegram = tool('other', 'feega_telegram_send');

    expect(decide(allowed, telegram, []).mode).toBe(Mode.Allow);
    expect(decide(allowed, telegram, taint).mode).toBe(Mode.Ask);
  });

  it('still edits and reads while tainted', () => {
    expect(decide(allowed, tool('edit', 'Edit a.ts'), taint).mode).toBe(Mode.Allow);
    expect(decide(allowed, tool('read', 'Read a.ts'), taint).mode).toBe(Mode.Allow);
  });

  it('keeps a block a block', () => {
    expect(decide({ table: { ...allMode(Mode.Allow), [ActionClass.Send]: Mode.Block } }, sends, taint).mode).toBe(Mode.Block);
  });

  it('asks before changing the policy file, tainted or not', () => {
    const edit = { kind: 'edit', title: 'Edit governance', paths: ['/app/.feega/governance.json'] };

    expect(decide(allowed, edit, []).mode).toBe(Mode.Ask);
    expect(decide(allowed, edit, taint).mode).toBe(Mode.Ask);
  });
});
