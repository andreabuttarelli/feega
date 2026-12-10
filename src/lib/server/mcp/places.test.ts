import { describe, expect, it } from 'vitest';
import { Surface } from './ports';
import { placesOf } from './places';

const NOW = new Date('2026-12-04T12:00:00.000Z');
const ago = (seconds: number) => new Date(NOW.getTime() - seconds * 1000).toISOString();

describe('placesOf', () => {
  it('offers a live share whose host beat recently as a relay place', () => {
    expect(placesOf({ sessions: [{ id: 'sid1', last_seen_at: ago(30) }], presence: [] }, NOW)).toEqual([{ surface: Surface.Relay, seenAt: ago(30), session: 'sid1' }]);
  });

  it('offers a cloud editor open in a browser as a cloud place', () => {
    expect(placesOf({ sessions: [], presence: [{ surface: 'cloud', last_seen_at: ago(20) }] }, NOW)).toEqual([{ surface: Surface.Cloud, seenAt: ago(20), session: null }]);
  });

  it('ignores a local editor with no live link, and anything stale', () => {
    const places = placesOf({ sessions: [{ id: 'old', last_seen_at: ago(3600) }], presence: [{ surface: 'local', last_seen_at: ago(5) }, { surface: 'cloud', last_seen_at: ago(3600) }] }, NOW);

    expect(places).toEqual([]);
  });

  it('puts the freshest place first', () => {
    const places = placesOf({ sessions: [{ id: 'sid1', last_seen_at: ago(90) }], presence: [{ surface: 'cloud', last_seen_at: ago(10) }] }, NOW);

    expect(places.map((place) => place.surface)).toEqual([Surface.Cloud, Surface.Relay]);
  });

  it('keeps one cloud place for several people with the browser open', () => {
    const places = placesOf({ sessions: [], presence: [{ surface: 'cloud', last_seen_at: ago(50) }, { surface: 'cloud', last_seen_at: ago(5) }] }, NOW);

    expect(places).toEqual([{ surface: Surface.Cloud, seenAt: ago(5), session: null }]);
  });
});
