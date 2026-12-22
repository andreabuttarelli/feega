import { describe, expect, it } from 'vitest';
import { canScrollBy, wheelGoesToChat } from './chat-wheel';

const box = (scrollTop: number, clientHeight: number, scrollHeight: number) => ({ scrollTop, clientHeight, scrollHeight });

describe('canScrollBy', () => {
  it('scrolls down while there is content below', () => {
    expect(canScrollBy(box(0, 100, 300), 40)).toBe(true);
  });

  it('does not scroll down at the end', () => {
    expect(canScrollBy(box(200, 100, 300), 40)).toBe(false);
  });

  it('scrolls up while there is content above', () => {
    expect(canScrollBy(box(50, 100, 300), -40)).toBe(true);
  });

  it('does not scroll up at the top', () => {
    expect(canScrollBy(box(0, 100, 300), -40)).toBe(false);
  });

  it('does not scroll a box without overflow', () => {
    expect(canScrollBy(box(0, 100, 100), 40)).toBe(false);
  });
});

describe('wheelGoesToChat', () => {
  const chat = box(100, 400, 2000);

  it('sends a wheel over empty space to the chat', () => {
    expect(wheelGoesToChat({ deltaY: 60, inside: [] }, chat)).toBe(true);
  });

  it('leaves a wheel to the composer while it has text to scroll', () => {
    expect(wheelGoesToChat({ deltaY: 60, inside: [box(0, 80, 400)] }, chat)).toBe(false);
  });

  it('sends the wheel to the chat once the composer is at its end', () => {
    expect(wheelGoesToChat({ deltaY: 60, inside: [box(320, 80, 400)] }, chat)).toBe(true);
  });

  it('does nothing when the chat itself cannot move', () => {
    expect(wheelGoesToChat({ deltaY: 60, inside: [] }, box(1600, 400, 2000))).toBe(false);
  });
});
