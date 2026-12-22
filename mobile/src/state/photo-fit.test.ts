import { describe, expect, it } from 'vitest';
import { SEALED_PLAIN_LIMIT } from '../transport/socket-link';
import { STEPS, photoBudget, resizeFor } from './photo-fit';

describe('how much room a picture has in a message', () => {
  it('splits what the relay leaves between the pictures', () => {
    const one = photoBudget(SEALED_PLAIN_LIMIT, 200, 1);
    const five = photoBudget(SEALED_PLAIN_LIMIT, 200, 5);

    expect(one).toBeGreaterThan(five * 4);
    expect(five * 5).toBeLessThan(SEALED_PLAIN_LIMIT);
  });

  it('shrinks the room as the text grows', () => {
    expect(photoBudget(SEALED_PLAIN_LIMIT, 50_000, 2)).toBeLessThan(photoBudget(SEALED_PLAIN_LIMIT, 100, 2));
  });

  it('never goes below zero', () => {
    expect(photoBudget(1000, 5000, 3)).toBe(0);
  });

  it('keeps five pictures and their text inside one relay message', () => {
    const budget = photoBudget(SEALED_PLAIN_LIMIT, 400, 5);
    const pictures = Array.from({ length: 5 }, () => ({ mimeType: 'image/jpeg', data: 'A'.repeat(budget) }));
    const message = JSON.stringify({ kind: 'ai-send', text: 'x'.repeat(100), context: null, images: pictures, chat: 'c1' });

    expect(new TextEncoder().encode(message).length).toBeLessThanOrEqual(SEALED_PLAIN_LIMIT);
  });
});

describe('the sizes a picture is tried at', () => {
  it('get smaller and rougher, never larger', () => {
    STEPS.slice(1).forEach((step, at) => {
      expect(step.edge).toBeLessThan(STEPS[at].edge);
      expect(step.quality).toBeLessThan(STEPS[at].quality);
    });
  });

  it('resizes along the long side', () => {
    expect(resizeFor(4000, 3000, 1600)).toEqual({ width: 1600 });
    expect(resizeFor(3000, 4000, 1600)).toEqual({ height: 1600 });
  });

  it('leaves a picture that is already small enough', () => {
    expect(resizeFor(800, 600, 1600)).toBeNull();
    expect(resizeFor(1600, 1600, 1600)).toBeNull();
  });
});
