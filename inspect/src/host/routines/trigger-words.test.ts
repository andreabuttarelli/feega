import { describe, expect, it } from 'vitest';
import { SignalKind } from '../signals/signal';
import { TriggerKind, type Trigger } from './routine';
import { eventNamesOf, triggerWords } from './trigger-words';

const app = (event: string, appName = 'linear'): Trigger => ({ kind: TriggerKind.App, app: appName, event, config: {}, filter: {} });

describe('trigger words', () => {
  it('names an app event from the catalog name and the app', () => {
    const names = eventNamesOf({ available: true, apps: [{ app: 'linear', events: [{ slug: 'LINEAR_ISSUE_CREATED_TRIGGER', name: 'New issue' }] }] });

    expect(triggerWords(app('LINEAR_ISSUE_CREATED_TRIGGER'), names)).toBe('New issue in Linear');
  });

  it('makes an unknown app event readable, never the slug', () => {
    const words = triggerWords(app('LINEAR_ISSUE_CREATE_TRIGGER'), {});

    expect(words).toBe('Issue create in Linear');
    expect(words).not.toMatch(/[A-Z]_|_/);
  });

  it('reads a catalog that is off or malformed as no names', () => {
    expect(eventNamesOf({ available: false, apps: [] })).toEqual({});
    expect(eventNamesOf('nope')).toEqual({});
  });

  it('says a schedule in words', () => {
    expect(triggerWords({ kind: TriggerKind.Cron, schedule: '0 9 * * 1' }, {})).toBe('Every Monday at 09:00');
    expect(triggerWords({ kind: TriggerKind.Cron, schedule: '30 18 * * *' }, {})).toBe('Every day at 18:30');
    expect(triggerWords({ kind: TriggerKind.Cron, schedule: '0 9 1 * *' }, {})).toBe('On a schedule (0 9 1 * *)');
  });

  it('says the other kinds in words', () => {
    expect(triggerWords({ kind: TriggerKind.Webhook }, {})).toBe('When its webhook is called');
    expect(triggerWords({ kind: TriggerKind.Github, event: 'issues.opened' }, {})).toBe('Issues opened on GitHub');
    expect(triggerWords({ kind: TriggerKind.Signal, signal: SignalKind.NewCommits }, {})).toBe('New commits land');
    expect(triggerWords({ kind: TriggerKind.Manual }, {})).toBe('Only when run by hand');
  });
});
