import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Onboarding } from '../messages';
import { Goal, Phase, StepId, type Welcome } from '../welcome/welcome';
import { eachProjectStore, memoryOnboardingStore, personOnboardingStore, welcomeClaim } from './onboarding';
import { welcomeHost, type SavedWelcome, type WelcomeDeps } from './welcome-host';

const NO_AI = { line: "Feega's AI is not switched on for your team yet. You can do all of this by hand.", buyUrl: null };

function deps(over: Partial<WelcomeDeps> = {}) {
  const shown: Welcome[] = [];
  const base: WelcomeDeps = {
    onboarding: memoryOnboardingStore(),
    store: { load: () => undefined, save: () => undefined },
    inventory: async () => ({ flows: [], boards: [], views: [] }),
    clues: async () => [],
    dataFiles: async () => [],
    known: async () => ({ figmaTokens: false, team: false }),
    components: async () => [{ name: 'Hero', file: 'src/Hero.tsx' }],
    drawn: async () => undefined,
    talked: () => false,
    stop: async () => undefined,
    setup: async () => ({ reply: '' }),
    exchange: async () => undefined,
    shown: (welcome) => void shown.push(welcome),
    claim: () => () => undefined,
    ...over
  };

  return { host: welcomeHost(base), shown };
}

describe('the welcome of a person who opens a project', () => {
  it('lets the first message change the app without asking for a yes', async () => {
    const { host } = deps();
    await host.open();

    const brief = await host.talked();

    expect(brief).toContain('make it now');
    expect(brief).not.toMatch(/wait for a yes before you write files/);
  });

  it('stays away when the conversation arrives while it is still getting ready', async () => {
    const { host, shown } = deps();
    const opening = host.open();

    await host.talked();
    await opening;

    expect(shown.map(({ phase }) => phase)).not.toContain(Phase.New);
  });

  it('shows up on the first open with what the project has', async () => {
    const { host, shown } = deps();

    await host.open();

    expect(shown.at(-1)).toMatchObject({ phase: Phase.New, scanned: true, components: [{ name: 'Hero', file: 'src/Hero.tsx' }] });
  });

  it('does not come back once the person has seen it', async () => {
    const onboarding = memoryOnboardingStore();
    await onboarding.markSeen();
    const { host, shown } = deps({ onboarding });

    await host.open();

    expect(shown.at(-1)?.phase).toBe(Phase.Closed);
    expect(await onboarding.read()).toBe(Onboarding.Met);
  });

  it('asks again in another project, unless the person already talked there', async () => {
    const person = memoryOnboardingStore();
    await person.markSeen();
    const fresh = deps({ onboarding: eachProjectStore(person) });
    const known = deps({ onboarding: eachProjectStore(person), talked: () => true });

    await fresh.host.open();
    await known.host.open();

    expect(fresh.shown.at(-1)?.phase).toBe(Phase.New);
    expect(known.shown.at(-1)?.phase).toBe(Phase.Closed);
  });

  it('stays gone after the person said later', async () => {
    let kept: SavedWelcome | undefined;
    const store = { load: () => kept, save: (saved: SavedWelcome) => void (kept = saved) };
    const step = { id: StepId.Flows, label: 'Map', folder: '.feega/flows/', count: 1 };
    await deps({ store }).host.later({ goals: [Goal.Paths], steps: [step], facts: null as never, wish: '' });
    const { host, shown } = deps({ store });

    await host.open();

    expect(shown.at(-1)?.phase).toBe(Phase.Closed);
  });

  it('says in one line what the AI needs when it cannot run, and still welcomes', async () => {
    const { host, shown } = deps({ note: async () => NO_AI });

    await host.open();

    expect(shown.at(-1)).toMatchObject({ phase: Phase.New, scanned: true, note: NO_AI });
  });

  it('has no note when the AI can run', async () => {
    const { host, shown } = deps({ note: async () => null });

    await host.open();

    expect(shown.at(-1)?.note).toBeUndefined();
  });
});

const deadPid = () => spawnSync(process.execPath, ['-e', '']).pid!;

const windowOn = (root: string) => deps({ onboarding: personOnboardingStore(root, 'ada'), claim: welcomeClaim(root, 'ada') });

describe('two windows on the same project', () => {
  it('shows the welcome in one window only', async () => {
    const root = mkdtempSync(join(tmpdir(), 'welcomed-'));
    const first = windowOn(root);
    const second = windowOn(root);

    await Promise.all([first.host.open(), second.host.open()]);

    const showing = [first, second].filter(({ shown }) => shown.some((welcome) => welcome.phase === Phase.New));
    expect(showing).toHaveLength(1);
  });

  it('shows it again when the window closes half way and opens again', async () => {
    const root = mkdtempSync(join(tmpdir(), 'welcomed-'));
    const first = windowOn(root);
    await first.host.open();
    first.host.release();
    const again = windowOn(root);

    await again.host.open();

    expect(first.shown.at(-1)?.phase).toBe(Phase.New);
    expect(again.shown.at(-1)?.phase).toBe(Phase.New);
  });

  it('takes over the welcome of a window that died', async () => {
    const root = mkdtempSync(join(tmpdir(), 'welcomed-'));
    const first = windowOn(root);
    await first.host.open();
    const claim = readdirSync(root).find((name) => name.endsWith('.claim'))!;
    writeFileSync(join(root, claim), String(deadPid()));
    const second = windowOn(root);

    await second.host.open();

    expect(second.shown.at(-1)?.phase).toBe(Phase.New);
  });

  it('still welcomes when the claim cannot be written', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'welcomed-')), 'file');
    writeFileSync(file, '');
    const { shown, host } = deps({ claim: welcomeClaim(join(file, 'state')) });

    await host.open();

    expect(shown.at(-1)?.phase).toBe(Phase.New);
  });

  it('leaves the claim once the person closes it', async () => {
    const root = mkdtempSync(join(tmpdir(), 'welcomed-'));
    const { host } = windowOn(root);
    await host.open();

    await host.close();

    expect(readdirSync(root).filter((name) => name.endsWith('.claim'))).toEqual([]);
  });
});

describe('remembering who has been welcomed', () => {
  it('stays with the project, so a rebuilt machine does not welcome the person again', async () => {
    const root = mkdtempSync(join(tmpdir(), 'welcomed-'));
    await personOnboardingStore(root, 'ada').markSeen();

    expect(await personOnboardingStore(root, 'ada').read()).toBe(Onboarding.Met);
  });

  it('is one person at a time', async () => {
    const root = mkdtempSync(join(tmpdir(), 'welcomed-'));
    await personOnboardingStore(root, 'ada').markSeen();

    expect(await personOnboardingStore(root, 'bo').read()).toBe(Onboarding.Pending);
  });

  it('does not put the id of the person in the project', async () => {
    const root = mkdtempSync(join(tmpdir(), 'welcomed-'));
    await personOnboardingStore(root, 'ada-secret-id').markSeen();

    const { readdirSync } = await import('node:fs');

    expect(readdirSync(join(root, '.feega', 'welcomed')).join()).not.toContain('ada');
  });
});
