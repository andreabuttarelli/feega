import { describe, expect, it } from 'vitest';
import { Brief, CLEAN, DASHBOARD_REQUEST, FREE, NOCTURNE_REQUEST } from './fixtures';
import { CLEAN_SLOT, FREE_SLOTS, LookKind, SLOTS, Source, type Look, type MakerEvent } from './model';
import { requestKindOf } from './kinds';
import { INSTANT, looksFor, scriptedImporter, scriptedMaker } from './scripted';
import { shadcnCss, shadcnTokens } from './shadcn';
import { differ, validSlots } from './slots';

const made = async (request: string, round = 0, slots = SLOTS) => {
  const events: MakerEvent[] = [];
  await scriptedMaker(INSTANT).make({ text: request, kind: requestKindOf(request) }, round, slots, (event) => events.push(event), new AbortController().signal);

  return events;
};

const readyLooks = (events: MakerEvent[]) => events.flatMap((event) => (event.kind === 'ready' ? [event.look] : []));

const REQUESTS = [NOCTURNE_REQUEST, DASHBOARD_REQUEST, 'a portfolio for my ceramics studio'];

const ROUNDS = [0, 1, 2, 3];

describe('the Clean slot', () => {
  it.each(REQUESTS)('is the first look for %s', (request) => {
    expect(looksFor(request, 0)[CLEAN_SLOT].kind).toBe(LookKind.Clean);
  });

  it.each(ROUNDS)('stays first and clean on round %i', (round) => {
    for (const request of REQUESTS) {
      const looks = looksFor(request, round);
      expect(validSlots(looks)).toBe(true);
      expect(looks.filter((look) => look.kind === LookKind.Clean)).toHaveLength(1);
    }
  });

  it('only asks the agents for the free slots on three more', async () => {
    const looks = readyLooks(await made(NOCTURNE_REQUEST, 1, FREE_SLOTS));
    expect(looks.map((look) => look.kind)).toEqual([LookKind.Free, LookKind.Free]);
  });

  it('is a neutral sans with thin lines, in both kinds of request', () => {
    for (const brief of [Brief.Site, Brief.Dashboard]) {
      const clean = CLEAN[brief];
      expect(clean.display).toBe(clean.body);
      expect(clean.radius).toBeGreaterThanOrEqual(8);
      expect(clean.radius).toBeLessThanOrEqual(10);
    }
  });

  it('is rejected in a free slot and a free look in the Clean slot', () => {
    const [free] = FREE[Brief.Site];
    expect(validSlots([free, free, free])).toBe(false);
    expect(validSlots([CLEAN[Brief.Site], FREE[Brief.Site][0], FREE[Brief.Site][0]])).toBe(false);
  });

  it('makes the free looks differ from each other and from Clean', () => {
    for (const brief of [Brief.Site, Brief.Dashboard]) {
      for (const round of ROUNDS) {
        const request = brief === Brief.Site ? NOCTURNE_REQUEST : DASHBOARD_REQUEST;
        expect(differ(looksFor(request, round))).toBe(true);
      }
    }
  });
});

describe('scripted look maker', () => {
  it('names the working agents by role, never by a person', async () => {
    const roles = (await made(NOCTURNE_REQUEST)).flatMap((event) => (event.kind === 'working' ? [event.agent.role] : []));
    expect(new Set(roles)).toEqual(new Set(['Colour', 'Type', 'Layout', 'Contrast']));
  });

  it('tells the agent working on each column before it is ready', async () => {
    const events = await made(NOCTURNE_REQUEST);
    for (const slot of SLOTS) {
      const first = events.findIndex((event) => event.slot === slot);
      expect(events[first].kind).toBe('working');
    }
    expect(readyLooks(events)).toHaveLength(3);
  });

  it('writes the headline about the request', async () => {
    const looks = readyLooks(await made('a portfolio for my ceramics studio'));
    expect(looks[0].headline).toBe('My ceramics studio.');
  });

  it('serves the dashboard looks for a dashboard request', async () => {
    const names = readyLooks(await made(DASHBOARD_REQUEST)).map((look) => look.name);
    expect(names[0]).toBe('Clean');
    expect(names).toHaveLength(3);
  });

  it('changes a look with words and keeps the rest', async () => {
    const events: MakerEvent[] = [];
    const look: Look = CLEAN[Brief.Site];
    await scriptedMaker(INSTANT).change(look, 'rounder corners', 0, (event) => events.push(event), new AbortController().signal);
    const changed = readyLooks(events)[0];
    expect(changed.radius).toBeGreaterThan(look.radius);
    expect(changed.palette).toEqual(look.palette);
  });
});

describe('imported design systems', () => {
  it.each([Source.Figma, Source.Penpot] as const)('use our electric blue, never purple, from %s', async (source) => {
    const { look } = await scriptedImporter(INSTANT).read(source, '', NOCTURNE_REQUEST);
    expect(look.palette.accent).toBe('#004dff');
    expect(look.palette.spot).toBe('#004dff');
  });
});

describe('shadcn tokens', () => {
  it('uses shadcn variable names so its components fit', () => {
    const tokens = shadcnTokens(CLEAN[Brief.Site]);
    for (const name of ['--background', '--foreground', '--primary', '--primary-foreground', '--card', '--muted', '--muted-foreground', '--border', '--ring', '--radius']) {
      expect(tokens).toHaveProperty([name]);
    }
    expect(tokens['--primary']).toBe(CLEAN[Brief.Site].palette.accent);
    expect(tokens['--radius']).toBe('0.5rem');
  });

  it('writes a :root block', () => {
    expect(shadcnCss(CLEAN[Brief.Dashboard])).toMatch(/^:root \{\n {2}--background: #0a0a0a;/);
  });
});
