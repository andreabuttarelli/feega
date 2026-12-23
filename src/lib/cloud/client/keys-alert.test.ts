import { describe, expect, it } from 'vitest';
import { Alert, keysAlertOf, type KeysApp, type KeysInput } from './keys-alert';

const app = (over: Partial<KeysApp> = {}): KeysApp => ({ state: 'up', reason: null, env: [], named: [], output: '', answer: 200, ...over });

const base = (over: Partial<KeysInput> = {}): KeysInput => ({ app: app(), canAct: true, asked: [], ...over });

const BROKEN = 500;

describe('the keys alert', () => {
  it('is a quiet notice, never a dialog, when keys are empty and the page works', () => {
    const alert = keysAlertOf(base({ app: app({ env: ['STRIPE_KEY', 'AUTH_SECRET'] }) }));

    expect(alert).toMatchObject({ kind: Alert.Notice, names: ['STRIPE_KEY', 'AUTH_SECRET'], stopping: [] });
  });

  it('stays a notice when the log names the empty keys but the app answers 200 (production, 23 December 2026)', () => {
    const alert = keysAlertOf(base({ app: app({ env: ['REDDIT_FEED_TOKEN', 'RESEND_API_KEY'], named: ['REDDIT_FEED_TOKEN', 'RESEND_API_KEY'], output: 'RESEND_API_KEY is not set, emails are off' }) }));

    expect(alert).toMatchObject({ kind: Alert.Notice, stopping: [] });
  });

  it('is a blocking alert when the app crashes and its error names a missing variable, those it names first', () => {
    const alert = keysAlertOf(base({ app: app({ state: 'down', reason: 'feega: PUBLIC_SUPABASE_ANON_KEY non configurata', env: ['STRIPE_KEY', 'PUBLIC_SUPABASE_ANON_KEY'], named: ['PUBLIC_SUPABASE_ANON_KEY'], answer: null }) }));

    expect(alert).toMatchObject({ kind: Alert.Blocking, names: ['PUBLIC_SUPABASE_ANON_KEY', 'STRIPE_KEY'], stopping: ['PUBLIC_SUPABASE_ANON_KEY'], title: 'this site needs its keys' });
  });

  it('is blocking when the app answers with a server error and its output names a missing variable, with no example file at all', () => {
    const alert = keysAlertOf(base({ app: app({ answer: BROKEN, output: 'Error: supabaseUrl is required. Set PUBLIC_SUPABASE_URL' }) }));

    expect(alert).toMatchObject({ kind: Alert.Blocking, names: ['PUBLIC_SUPABASE_URL'] });
  });

  it.each([
    ['Error: STRIPE_KEY is not configured', 'STRIPE_KEY'],
    ['missing env AUTH_SECRET', 'AUTH_SECRET'],
    ['AUTH_SECRET is undefined', 'AUTH_SECRET'],
    ['required: AUTH_SECRET', 'AUTH_SECRET'],
    ['AUTH_SECRET non configurata', 'AUTH_SECRET']
  ])('reads "%s" as a missing variable once the app answers with an error', (output, name) => {
    expect(keysAlertOf(base({ app: app({ answer: BROKEN, output }) }))).toMatchObject({ kind: Alert.Blocking, names: [name] });
  });

  it('takes a missing word and a name together only inside one line of the output', () => {
    const apart = keysAlertOf(base({ app: app({ answer: BROKEN, output: 'warning: value is undefined|started with REDDIT_FEED_TOKEN' }) }));
    const together = keysAlertOf(base({ app: app({ answer: BROKEN, output: 'warning: value is undefined|REDDIT_FEED_TOKEN is not set' }) }));

    expect(apart).toBeNull();
    expect(together).toMatchObject({ kind: Alert.Blocking, names: ['REDDIT_FEED_TOKEN'] });
  });

  it('is nothing when the app answers with an error that names no key', () => {
    expect(keysAlertOf(base({ app: app({ answer: BROKEN, output: 'Error: connection refused' }) }))).toBeNull();
  });

  it('is nothing when the app crashes for another reason', () => {
    expect(keysAlertOf(base({ app: app({ state: 'down', reason: 'feega: No dev script in package.json (scripts: build).', answer: null }) }))).toBeNull();
  });

  it('is nothing for a project without keys, as a new empty one', () => {
    expect(keysAlertOf(base())).toBeNull();
  });

  it('is nothing before the app has been probed', () => {
    expect(keysAlertOf(base({ app: null }))).toBeNull();
  });

  it('is nothing while the app is starting', () => {
    expect(keysAlertOf(base({ app: app({ state: 'starting', answer: null, env: ['STRIPE_KEY'] }) }))).toBeNull();
  });

  it('tells a person who cannot act that the team has to add the keys, only when the site is stopped', () => {
    const crash = app({ state: 'down', reason: 'feega: STRIPE_KEY is required', env: ['STRIPE_KEY'], named: ['STRIPE_KEY'], answer: null });

    expect(keysAlertOf(base({ app: crash, canAct: false }))).toMatchObject({ kind: Alert.AskTeam, message: "The team needs to add this site's keys." });
    expect(keysAlertOf(base({ app: app({ env: ['STRIPE_KEY'] }), canAct: false }))).toBeNull();
  });

  it('never reminds of the keys the person was already asked about and left, only of new ones, and never hides a blocking alert', () => {
    const crash = app({ state: 'down', reason: 'feega: STRIPE_KEY is required', env: ['STRIPE_KEY'], named: ['STRIPE_KEY'], answer: null });
    const empty = app({ env: ['REDDIT_FEED_TOKEN', 'RESEND_API_KEY'] });

    expect(keysAlertOf(base({ app: empty, asked: ['REDDIT_FEED_TOKEN', 'RESEND_API_KEY'] }))).toBeNull();
    expect(keysAlertOf(base({ app: empty, asked: ['REDDIT_FEED_TOKEN'] }))).toMatchObject({ kind: Alert.Notice, names: ['RESEND_API_KEY'] });
    expect(keysAlertOf(base({ app: crash, asked: ['STRIPE_KEY'] }))).toMatchObject({ kind: Alert.Blocking });
  });

  it('is nothing once every key is set', () => {
    expect(keysAlertOf(base({ app: app({ output: 'ready' }) }))).toBeNull();
  });
});
