import { describe, expect, it } from 'vitest';
import { ENTRY_DROP, HEADER_CLEAR, routeLines, type Card, type Pt, type RouteLine } from './router';

const CARD_W = 425;

function seeded(seed: number) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;

    return state / 4294967296;
  };
}

function randomMap(seed: number) {
  const next = seeded(seed);
  const columns = 1 + Math.floor(next() * 8);
  const cards: Card[] = [];
  for (let col = 0; col < columns; col++) {
    let y = 80;
    const count = 1 + Math.floor(next() * 4);
    for (let row = 0; row < count; row++) {
      const h = 200 + Math.floor(next() * 5800);
      cards.push({ id: `c${col}-${row}`, x: col * (CARD_W + 260), y, w: CARD_W, h });
      y += h + 60;
    }
  }
  const lines: RouteLine[] = [];
  const count = 1 + Math.floor(next() * 40);
  for (let one = 0; one < count; one++) {
    const from = cards[Math.floor(next() * cards.length)];
    const to = cards[Math.floor(next() * cards.length)];
    if (from.id === to.id) {
      continue;
    }
    lines.push({ id: `l${one}`, from: from.id, to: to.id, start: { x: from.x + 40 + next() * 300, y: from.y + 20 + next() * (from.h - 40) } });
  }

  return { cards, lines };
}

const inside = (card: Card, pt: Pt) => pt.x > card.x && pt.x < card.x + card.w && pt.y > card.y && pt.y < card.y + card.h;

function crosses(card: Card, a: Pt, b: Pt): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2);
  for (let step = 0; step <= steps; step++) {
    const t = steps === 0 ? 0 : step / steps;
    if (inside(card, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })) {
      return true;
    }
  }

  return false;
}

describe('routeLines', () => {
  it('keeps every segment out of every card except the first stub in its own picture', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { cards, lines } = randomMap(seed);
      const routes = routeLines(cards, lines);
      for (const line of lines) {
        const points = routes.get(line.id)!;
        for (let leg = 0; leg < points.length - 1; leg++) {
          for (const card of cards) {
            const own = card.id === line.from && leg === 0;
            expect(own || !crosses(card, points[leg], points[leg + 1]), `seed ${seed} line ${line.id} leg ${leg} card ${card.id}`).toBe(true);
          }
        }
      }
    }
  });

  it('always enters the target at its left edge, a little below its top', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { cards, lines } = randomMap(seed);
      const routes = routeLines(cards, lines);
      for (const line of lines) {
        const end = routes.get(line.id)!.at(-1)!;
        const card = cards.find((one) => one.id === line.to)!;

        expect(end.x).toBe(card.x);
        expect(end.y).toBe(card.y + ENTRY_DROP);
      }
    }
  });

  it('goes straight from the next column lane into the left edge', () => {
    const cards: Card[] = [{ id: 'a', x: 0, y: 80, w: CARD_W, h: 400 }, { id: 'b', x: CARD_W + 260, y: 80, w: CARD_W, h: 400 }];
    const points = routeLines(cards, [{ id: 'l', from: 'a', to: 'b', start: { x: 300, y: 150 } }]).get('l')!;

    expect(points.length).toBeLessThanOrEqual(5);
    expect(points.at(-1)!.x).toBe(cards[1].x);
    expect(points.at(-1)!.y).toBe(cards[1].y + ENTRY_DROP);
  });

  it('gives lines in one lane different slots', () => {
    const cards: Card[] = [{ id: 'a', x: 0, y: 80, w: CARD_W, h: 800 }, { id: 'b', x: CARD_W + 260, y: 80, w: CARD_W, h: 800 }];
    const routes = routeLines(cards, [{ id: 'one', from: 'a', to: 'b', start: { x: 300, y: 150 } }, { id: 'two', from: 'a', to: 'b', start: { x: 300, y: 600 } }]);

    expect(routes.get('one')![1].x).not.toBe(routes.get('two')![1].x);
  });
});

describe('routeLines lanes', () => {
  const column = (x: number): Card[] => [{ id: `${x}a`, x, y: 100, w: CARD_W, h: 400 }, { id: `${x}b`, x, y: 560, w: CARD_W, h: 400 }];

  it('a target below in the same column never goes over the top', () => {
    const cards = column(0);
    const points = routeLines(cards, [{ id: 'l', from: '0a', to: '0b', start: { x: 300, y: 150 } }]).get('l')!;

    expect(Math.min(...points.map((pt) => pt.y))).toBeGreaterThanOrEqual(100);
  });

  it('going back to an earlier column runs above the column titles', () => {
    const cards = [...column(0), ...column(CARD_W + 260)];
    const points = routeLines(cards, [{ id: 'l', from: `${CARD_W + 260}a`, to: '0a', start: { x: CARD_W + 260 + 300, y: 150 } }]).get('l')!;

    expect(Math.min(...points.map((pt) => pt.y))).toBeLessThanOrEqual(100 - HEADER_CLEAR);
  });
});
