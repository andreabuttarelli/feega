import { describe, expect, it } from 'vitest';
import { Brief, DASHBOARD_REQUEST, LOOKS, NOCTURNE_REQUEST } from './fixtures';
import type { Look, MakerEvent } from './model';
import { INSTANT, scriptedMaker } from './scripted';

const made = async (request: string) => {
  const events: MakerEvent[] = [];
  await scriptedMaker(INSTANT).make(request, 0, (event) => events.push(event));

  return events;
};

const readyLooks = (events: MakerEvent[]) => events.flatMap((event) => (event.kind === 'ready' ? [event.look] : []));

const distinct = (looks: Look[], pick: (look: Look) => unknown) => new Set(looks.map(pick)).size;

describe('scripted look maker', () => {
  it.each([Brief.Site, Brief.Dashboard])('makes three looks that are not recolours of each other for a %s', (brief) => {
    const looks = LOOKS[brief];
    expect(looks).toHaveLength(3);
    expect(distinct(looks, (look) => look.palette.page)).toBe(3);
    expect(distinct(looks, (look) => look.palette.accent)).toBe(3);
    expect(distinct(looks, (look) => look.layout)).toBe(3);
    expect(distinct(looks, (look) => look.radius)).toBe(3);
    expect(distinct(looks, (look) => `${look.display}/${look.body}`)).toBe(3);
  });

  it('tells the agent working on each column before it is ready', async () => {
    const events = await made(NOCTURNE_REQUEST);
    for (const slot of [0, 1, 2]) {
      const first = events.findIndex((event) => event.slot === slot);
      expect(events[first].kind).toBe('working');
    }
    expect(readyLooks(events)).toHaveLength(3);
  });

  it('writes the headline about the request', async () => {
    const looks = readyLooks(await made('a portfolio for my ceramics studio'));
    expect(looks[0].headline).toBe('My ceramics studio.');
  });

  it('keeps the hand written Nocturne headlines', async () => {
    const headlines = readyLooks(await made(NOCTURNE_REQUEST)).map((look) => look.headline);
    expect(headlines.sort()).toEqual(LOOKS[Brief.Site].map((look) => look.headline).sort());
  });

  it('serves the dashboard looks for a dashboard request', async () => {
    expect(readyLooks(await made(DASHBOARD_REQUEST)).map((look) => look.name).sort()).toEqual(['Flour', 'Graphite', 'Ledger']);
  });

  it('changes a look with words and keeps the rest', async () => {
    const events: MakerEvent[] = [];
    const [look] = LOOKS[Brief.Site];
    await scriptedMaker(INSTANT).change(look, 'rounder corners', 0, (event) => events.push(event));
    const changed = readyLooks(events)[0];
    expect(changed.radius).toBeGreaterThan(look.radius);
    expect(changed.palette).toEqual(look.palette);
  });
});
