import { describe, expect, it } from 'vitest';
import { COMFORTABLE_CANVAS_PX, RoomPlan, roomPlan } from './canvas-room';

const base = { viewport: 1440, rail: 48, left: 288, right: 288, chat: 0, leftOpen: true, autoClosed: false };

describe('room for the canvas', () => {
  it('keeps the panels when the canvas stays comfortable beside the chat', () => {
    expect(roomPlan({ ...base, viewport: 1920, chat: 420 })).toBe(RoomPlan.Keep);
  });

  it('closes the left panel when the chat would squeeze the canvas', () => {
    const squeezed = { ...base, viewport: 1100, chat: 420 };

    expect(1100 - 48 - 288 - 288 - 420).toBeLessThan(COMFORTABLE_CANVAS_PX);
    expect(roomPlan(squeezed)).toBe(RoomPlan.CloseLeft);
  });

  it('opens it again when the chat goes away, but only if the chat closed it', () => {
    expect(roomPlan({ ...base, viewport: 1100, leftOpen: false, autoClosed: true })).toBe(RoomPlan.OpenLeft);
    expect(roomPlan({ ...base, viewport: 1100, leftOpen: false, autoClosed: false })).toBe(RoomPlan.Keep);
  });

  it('keeps the panel closed while the chat would still squeeze the canvas', () => {
    expect(roomPlan({ ...base, viewport: 1100, chat: 420, leftOpen: false, autoClosed: true })).toBe(RoomPlan.Keep);
  });

  it('opens it again when the chat gets narrower and there is room', () => {
    expect(roomPlan({ ...base, viewport: 1700, chat: 300, leftOpen: false, autoClosed: true })).toBe(RoomPlan.OpenLeft);
  });

  it('does nothing when the chat is an overlay and takes no room', () => {
    expect(roomPlan({ ...base, viewport: 800, chat: 0 })).toBe(RoomPlan.Keep);
  });
});
