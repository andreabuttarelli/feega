import { describe, expect, it } from 'vitest';
import { Alert, keysAlertOf, type KeysInput } from './keys-alert';

const base = (over: Partial<KeysInput> = {}): KeysInput => ({ app: { state: 'up', reason: null, env: [], named: [], output: '' }, canAct: true, dismissed: false, ...over });

describe('the keys alert', () => {
  it('is a quiet notice when keys are missing and the page works', () => {
    const alert = keysAlertOf(base({ app: { state: 'up', reason: null, env: ['STRIPE_KEY', 'AUTH_SECRET'], named: [], output: '' } }));

    expect(alert).toMatchObject({ kind: Alert.Notice, names: ['STRIPE_KEY', 'AUTH_SECRET'], stopping: [] });
  });

  it('is a blocking alert when the app crashes and its error names a missing variable, those it names first', () => {
    const alert = keysAlertOf(base({ app: { state: 'down', reason: 'feega: PUBLIC_SUPABASE_ANON_KEY non configurata', env: ['STRIPE_KEY', 'PUBLIC_SUPABASE_ANON_KEY'], named: ['PUBLIC_SUPABASE_ANON_KEY'], output: '' } }));

    expect(alert).toMatchObject({ kind: Alert.Blocking, names: ['PUBLIC_SUPABASE_ANON_KEY', 'STRIPE_KEY'], stopping: ['PUBLIC_SUPABASE_ANON_KEY'], title: "This site can't start without its keys" });
  });

  it('is blocking when the page runs but its error output names a missing variable, with no example file at all', () => {
    const alert = keysAlertOf(base({ app: { state: 'up', reason: null, env: [], named: [], output: 'Error: supabaseUrl is required. Set PUBLIC_SUPABASE_URL' } }));

    expect(alert).toMatchObject({ kind: Alert.Blocking, names: ['PUBLIC_SUPABASE_URL'] });
  });

  it.each([
    ['Error: STRIPE_KEY is not configured', 'STRIPE_KEY'],
    ['missing env AUTH_SECRET', 'AUTH_SECRET'],
    ['AUTH_SECRET is undefined', 'AUTH_SECRET'],
    ['required: AUTH_SECRET', 'AUTH_SECRET'],
    ['AUTH_SECRET non configurata', 'AUTH_SECRET']
  ])('reads "%s" as a missing variable', (output, name) => {
    expect(keysAlertOf(base({ app: { state: 'up', reason: null, env: [], named: [], output } }))).toMatchObject({ kind: Alert.Blocking, names: [name] });
  });

  it('is nothing when the app crashes for another reason', () => {
    expect(keysAlertOf(base({ app: { state: 'down', reason: 'feega: No dev script in package.json (scripts: build).', env: [], named: [], output: '' } }))).toBeNull();
  });

  it('is nothing for a project without keys, as a new empty one', () => {
    expect(keysAlertOf(base())).toBeNull();
  });

  it('is nothing before the app has been probed', () => {
    expect(keysAlertOf(base({ app: null }))).toBeNull();
  });

  it('tells a person who cannot act that the team has to add the keys, blocking or not', () => {
    const missing = { state: 'up', reason: null, env: ['STRIPE_KEY'], named: [], output: '' };
    const crash = { state: 'down', reason: 'feega: STRIPE_KEY is required', env: ['STRIPE_KEY'], named: ['STRIPE_KEY'], output: '' };

    expect(keysAlertOf(base({ app: missing, canAct: false }))).toMatchObject({ kind: Alert.AskTeam, message: "The team needs to add this site's keys." });
    expect(keysAlertOf(base({ app: crash, canAct: false }))).toMatchObject({ kind: Alert.AskTeam });
  });

  it('lets a notice be dismissed, never the blocking alert', () => {
    const missing = { state: 'up', reason: null, env: ['STRIPE_KEY'], named: [], output: '' };
    const crash = { state: 'down', reason: 'feega: STRIPE_KEY is required', env: ['STRIPE_KEY'], named: ['STRIPE_KEY'], output: '' };

    expect(keysAlertOf(base({ app: missing, dismissed: true }))).toBeNull();
    expect(keysAlertOf(base({ app: crash, dismissed: true }))).toMatchObject({ kind: Alert.Blocking });
  });

  it('is nothing once every key is set', () => {
    expect(keysAlertOf(base({ app: { state: 'up', reason: null, env: [], named: [], output: 'ready' } }))).toBeNull();
  });
});
