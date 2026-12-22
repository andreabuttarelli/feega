import { describe, expect, it } from 'vitest';
import { amend, compose, describeRoutine, idFrom } from './compose';
import { TriggerKind, type Routine } from './routine';

const agents = ['designer', 'growth'];
const monday = new Date(2026, 11, 22, 12, 0).getTime();

const draft = { name: 'Weekly home check', agent: 'designer', prompt: 'Check the home page.', trigger: { kind: 'cron', schedule: '0 9 * * 1' } };

const made = (input = draft): Routine => (compose(input, { taken: [], agents }) as { routine: Routine }).routine;

describe('compose', () => {
  it('makes a routine that is off until the person switches it on', () => {
    expect(compose(draft, { taken: [], agents })).toEqual({ routine: expect.objectContaining({ id: 'weekly-home-check', enabled: false, trigger: { kind: TriggerKind.Cron, schedule: '0 9 * * 1' }, scope: ['/'] }) });
  });

  it('refuses a cron that does not parse and says what a cron needs', () => {
    expect(compose({ ...draft, trigger: { kind: 'cron', schedule: 'every monday' } }, { taken: [], agents })).toEqual({ problem: expect.stringMatching(/five field/) });
  });

  it('refuses a trigger kind it does not know and lists the kinds', () => {
    expect(compose({ ...draft, trigger: { kind: 'carrier-pigeon' } }, { taken: [], agents })).toEqual({ problem: expect.stringMatching(/cron.*signal.*webhook.*github/s) });
  });

  it('refuses an agent that is not in the team and lists the ones that are', () => {
    expect(compose({ ...draft, agent: 'wizard' }, { taken: [], agents })).toEqual({ problem: expect.stringMatching(/wizard.*designer, growth/) });
  });

  it('refuses a name already taken instead of overwriting it', () => {
    expect(compose(draft, { taken: ['weekly-home-check'], agents })).toEqual({ problem: expect.stringMatching(/already exists.*update/i) });
  });

  it('builds an id from the name', () => {
    expect(idFrom('Every Monday: check the Home page!')).toBe('every-monday-check-the-home-page');
  });

  it('builds repository, signal and webhook triggers through the same table', () => {
    const kinds = [
      { kind: 'github', event: 'issues.opened' },
      { kind: 'signal', signal: 'new-commits' },
      { kind: 'webhook' }
    ].map((trigger) => made({ ...draft, trigger }).trigger.kind);

    expect(kinds).toEqual([TriggerKind.Github, TriggerKind.Signal, TriggerKind.Webhook]);
  });
});

describe('amend', () => {
  it('changes a field and keeps the routine switched as it was', () => {
    const on = { ...made(), enabled: true };

    expect(amend(on, { prompt: 'Check the pricing page.' }, agents)).toEqual({ routine: { ...on, prompt: 'Check the pricing page.' } });
  });

  it('never switches a routine on', () => {
    expect(amend(made(), { enabled: true } as never, agents)).toEqual({ routine: made() });
  });

  it('refuses a change that makes the file unreadable', () => {
    expect(amend(made(), { trigger: { kind: 'cron', schedule: 'x' } }, agents)).toEqual({ problem: expect.stringMatching(/five field/) });
  });
});

describe('describeRoutine', () => {
  it('says in one line what was set, that it is off, and its next run', () => {
    expect(describeRoutine(made(), monday)).toBe('Weekly home check: Schedule 0 9 * * 1, agent designer. Off. When on, next run Mon 28 Dec 09:00. It asks you first.');
  });

  it('has no next run for an event trigger and says what starts it', () => {
    const routine = made({ ...draft, trigger: { kind: 'github', event: 'issues.opened' } });

    expect(describeRoutine(routine, monday)).toBe('Weekly home check: GitHub issues.opened, agent designer. Off. It runs when the event arrives, after you say yes.');
  });
});
