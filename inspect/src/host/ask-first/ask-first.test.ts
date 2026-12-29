import { describe, expect, it } from 'vitest';
import { askFirst, HeardKind, Proposed, type AskDeps } from './ask-first';
import { EMPTY_BOOK, type Book } from './book';
import { MessageOrigin } from '../../messages';
import { TriggerKind } from '../routines/routine';
import { SignalKind } from '../signals/signal';
import { Starter, type Finding, type Offer } from './starters';

const DAY_MS = 24 * 60 * 60 * 1000;

const finding = (key: string, text: string, route: string | null = '/pricing'): Finding => ({ key, text, route });

const fixes = (findings: Finding[], agent = 'designer'): Offer => ({ starter: Starter.Fixes, agent, findings, payload: { text: 'Fix the findings.', by: { origin: MessageOrigin.Feega } } });

const threeFindings = [finding('contrast', 'CTA contrast low'), finding('header', 'mobile header overflows'), finding('blues', 'two different blues')];

function setup(over: Partial<AskDeps> = {}) {
  const said: { agent: string; text: string }[] = [];
  const notified: string[] = [];
  const ran: string[] = [];
  let book: Book = EMPTY_BOOK;
  let at = Date.parse('2026-12-21T10:00:00Z');
  const deps: AskDeps = {
    book: { load: async () => book, save: async (next) => void (book = next) },
    history: async () => [],
    remaining: async () => null,
    say: async (agent, text) => (said.push({ agent, text }), true),
    notify: async (agent, text) => void notified.push(`${agent}: ${text}`),
    run: { task: async (agent, text) => void ran.push(`task ${agent} ${text}`), wake: async (request) => void ran.push(`wake ${request.signal.fingerprint}`), routine: async (id) => void ran.push(`routine ${id}`) },
    now: () => at,
    newId: () => 'ask1',
    ...over
  };

  return { ask: askFirst(deps), said, notified, ran, later: (ms: number) => (at += ms), book: () => book };
}

describe('a proposal from an agent that may not start', () => {
  it('says nothing and writes nothing', async () => {
    const { ask, said, book } = setup({ mayStart: async () => false });

    expect(await ask.propose(fixes(threeFindings))).toBe(Proposed.Skipped);

    expect(said).toEqual([]);
    expect(book().pending).toEqual([]);
  });
});

describe('a waiting proposal of an agent turned Off', () => {
  it('is not delivered', async () => {
    let on = true;
    const { ask, said, book } = setup({ mayStart: async () => on, say: undefined });
    await ask.propose(fixes(threeFindings));
    on = false;
    const late = setup({ mayStart: async () => on });

    await late.ask.propose(fixes(threeFindings));
    await ask.deliver();

    expect(said).toEqual([]);
    expect(late.said).toEqual([]);
    expect(book().pending).toHaveLength(1);
  });
});

describe('a proposal instead of work', () => {
  it('posts one short message and runs nothing', async () => {
    const { ask, said, ran } = setup();

    expect(await ask.propose(fixes(threeFindings))).toBe(Proposed.Asked);

    expect(ran).toEqual([]);
    expect(said).toHaveLength(1);
    expect(said[0]!.agent).toBe('designer');
    expect(said[0]!.text).toBe('Found 3 things on /pricing: CTA contrast low, mobile header overflows, two different blues. Fix them? About 30k tokens.');
  });

  it('sends the same words to Telegram through the notify path', async () => {
    const { ask, said, notified } = setup();

    await ask.propose(fixes(threeFindings));

    expect(notified).toEqual([`designer: ${said[0]!.text}`]);
  });

  it('derives the estimate from past runs of the agent', async () => {
    const { ask, said } = setup({ history: async () => [38_000, 42_000, 40_000] });

    await ask.propose(fixes(threeFindings));

    expect(said[0]!.text).toContain('About 40k tokens.');
  });

  it('names the remaining budget when the estimate is a large share of it', async () => {
    const { ask, said } = setup({ history: async () => [40_000], remaining: async () => 100_000 });

    await ask.propose(fixes(threeFindings));

    expect(said[0]!.text).toContain('That is a big part of the 100k tokens left today.');
  });

  it('keeps the message for the editor to show when nobody can say it now', async () => {
    const { ask, said, book } = setup({ say: undefined });

    await ask.propose(fixes(threeFindings));
    expect(book().pending).toHaveLength(1);
    expect(book().pending[0]!.delivered).toBe(false);
    expect(said).toEqual([]);
  });
});

describe('equal findings', () => {
  const tap = (key: string): Finding => ({ key, text: 'tap target smaller than a finger', many: 'tap targets smaller than a finger', route: '/' });

  it('are said once with their count', async () => {
    const { ask, said } = setup();

    await ask.propose(fixes([tap('a'), tap('b'), tap('c')]));

    expect(said[0]!.text).toBe('Found 3 tap targets smaller than a finger on /. Fix them? About 30k tokens.');
  });

  it('leave room for the other kinds', async () => {
    const { ask, said } = setup();

    await ask.propose(fixes([tap('a'), tap('b'), finding('contrast', 'CTA contrast low', '/'), finding('blues', 'two different blues', '/'), finding('alt', 'image without a description', '/')]));

    expect(said[0]!.text).toContain('Found 5 things on /: 2 tap targets smaller than a finger, CTA contrast low, two different blues and 1 more.');
  });

  it('are counted when they have no plural', async () => {
    const { ask, said } = setup();

    await ask.propose({ starter: Starter.Routine, agent: 'designer', findings: [finding('a', 'Routine Tidy is waiting'), finding('b', 'Routine Tidy is waiting')], payload: { id: 'tidy', event: { kind: TriggerKind.Manual } as never } });

    expect(said[0]!.text).toContain('Routine Tidy is waiting (2 times).');
  });
});

describe('a proposal before the person has written', () => {
  it('waits, then is said once, and a yes given a day later still counts', async () => {
    let quiet = true;
    const { ask, said, notified, ran, later } = setup({ quiet: () => quiet });
    await ask.propose(fixes(threeFindings));

    expect(said).toEqual([]);
    expect(notified).toEqual([]);

    later(2 * DAY_MS);
    quiet = false;
    await ask.deliver();
    await ask.deliver();
    expect(said).toHaveLength(1);

    await ask.heard('designer', 'yes');
    expect(ran).toHaveLength(1);
  });
});

describe('the same findings are not asked again', () => {
  it('skips findings asked within the cooldown', async () => {
    const { ask, said, later } = setup();

    await ask.propose(fixes(threeFindings));
    later(DAY_MS);

    expect(await ask.propose(fixes(threeFindings))).toBe(Proposed.Skipped);
    expect(said).toHaveLength(1);
  });

  it('asks only about the new findings', async () => {
    const { ask, said } = setup();

    await ask.propose(fixes(threeFindings.slice(0, 2)));
    await ask.heard('designer', 'later');
    await ask.propose(fixes([...threeFindings.slice(0, 2), finding('alt', 'images without alt text')]));

    expect(said[1]!.text).toMatch(/^Found 1 thing on \/pricing: images without alt text\. Fix it\?/);
  });

  it('asks again once the cooldown is over', async () => {
    const { ask, said, later } = setup();

    await ask.propose(fixes(threeFindings));
    await ask.heard('designer', 'later');
    later(8 * DAY_MS);

    expect(await ask.propose(fixes(threeFindings))).toBe(Proposed.Asked);
    expect(said).toHaveLength(2);
  });

  it('waits much longer after a no', async () => {
    const { ask, later } = setup();

    await ask.propose(fixes(threeFindings));
    await ask.heard('designer', 'no');
    later(8 * DAY_MS);

    expect(await ask.propose(fixes(threeFindings))).toBe(Proposed.Skipped);
  });

  it('keeps one open question per agent', async () => {
    const { ask, said } = setup();

    await ask.propose(fixes(threeFindings.slice(0, 1)));

    expect(await ask.propose(fixes(threeFindings.slice(1)))).toBe(Proposed.Skipped);
    expect(said).toHaveLength(1);
  });
});

describe('the answer in plain chat', () => {
  it('a yes starts the task within the stated budget', async () => {
    const { ask, ran } = setup({ history: async () => [40_000] });
    await ask.propose(fixes(threeFindings));

    const heard = await ask.heard('designer', 'sì');
    heard.kind === HeardKind.Settled && (await heard.done);

    expect(heard.kind).toBe(HeardKind.Settled);
    expect(ran).toHaveLength(1);
    expect(ran[0]).toContain('Fix the findings.');
    expect(ran[0]).toContain('about 40k tokens');
    expect(ran[0]).toContain('warn');
  });

  it('a yes closes the question so the next reply is a normal turn', async () => {
    const { ask } = setup();
    await ask.propose(fixes(threeFindings));
    await ask.heard('designer', 'yes');

    expect((await ask.heard('designer', 'yes')).kind).toBe(HeardKind.Pass);
  });

  it('a no runs nothing and answers in one line', async () => {
    const { ask, ran } = setup();
    await ask.propose(fixes(threeFindings));

    const heard = await ask.heard('designer', 'no');

    expect(heard.kind).toBe(HeardKind.Settled);
    expect(ran).toEqual([]);
  });

  it('later runs nothing either', async () => {
    const { ask } = setup();
    await ask.propose(fixes(threeFindings));

    expect((await ask.heard('designer', 'later')).kind).toBe(HeardKind.Settled);
  });

  it('any other reply goes to the agent with what it proposed', async () => {
    const { ask } = setup();
    await ask.propose(fixes(threeFindings));

    const heard = await ask.heard('designer', 'only the first');

    expect(heard.kind).toBe(HeardKind.Brief);
    expect(heard.kind === HeardKind.Brief && heard.brief).toContain('CTA contrast low');
    expect(heard.kind === HeardKind.Brief && heard.brief).toContain('do nothing');
  });

  it('a new request after a proposal does not approve the proposal', async () => {
    const { ask } = setup();
    await ask.propose(fixes(threeFindings));

    const heard = await ask.heard('designer', 'Make this green');

    expect(heard.kind === HeardKind.Brief && heard.brief).toContain('They have not approved it.');
    expect(heard.kind === HeardKind.Brief && heard.brief).not.toContain('Fix the findings.');
  });

  it('a chat with no open question passes through', async () => {
    const { ask } = setup();

    expect((await ask.heard('designer', 'yes')).kind).toBe(HeardKind.Pass);
  });

  it('an old question no longer takes a stray yes', async () => {
    const { ask, later } = setup();
    await ask.propose(fixes(threeFindings));
    later(2 * DAY_MS);

    expect((await ask.heard('designer', 'yes')).kind).toBe(HeardKind.Pass);
  });

  it('another agent chat is not affected', async () => {
    const { ask } = setup();
    await ask.propose(fixes(threeFindings));

    expect((await ask.heard('developer', 'yes')).kind).toBe(HeardKind.Pass);
  });
});

describe('work that is not a chat turn', () => {
  const request = { agent: 'developer', signal: { kind: SignalKind.NewCommits, project: 'app', route: '/', fingerprint: 'abc' } };

  it('a yes on a wake signal runs it, a no does not', async () => {
    const yes = setup();
    await yes.ask.propose({ starter: Starter.Signal, agent: 'developer', findings: [finding('abc', 'new commits on /', '/')], payload: { request } });
    const heard = await yes.ask.heard('developer', 'go');
    heard.kind === HeardKind.Settled && (await heard.done);

    expect(heard.kind).toBe(HeardKind.Settled);
    expect(yes.ran).toEqual(['wake abc']);

    const no = setup();
    await no.ask.propose({ starter: Starter.Signal, agent: 'developer', findings: [finding('abc', 'new commits on /', '/')], payload: { request } });
    await no.ask.heard('developer', 'no');

    expect(no.ran).toEqual([]);
  });

  it('a yes on a routine runs that routine', async () => {
    const { ask, ran } = setup();
    await ask.propose({ starter: Starter.Routine, agent: 'seo-geo', findings: [finding('weekly:1', 'weekly SEO check is due', null)], payload: { id: 'weekly', event: { kind: TriggerKind.Cron, routineId: 'weekly', at: 1 } } });

    const heard = await ask.heard('seo-geo', 'yes');
    heard.kind === HeardKind.Settled && (await heard.done);

    expect(ran).toEqual(['routine weekly']);
  });
});

describe('an ok after the chat moved on', () => {
  it('goes to what was asked last, not to the older offer', async () => {
    const { ask, said, ran } = setup();
    await ask.propose(fixes(threeFindings));

    expect(await ask.heard('designer', 'ok', 'Put both frames on the board?')).toEqual({ kind: HeardKind.Pass });
    expect(ran).toEqual([]);

    const heard = await ask.heard('designer', 'ok', said[0]!.text);
    expect(heard.kind).toBe(HeardKind.Settled);
  });
});
