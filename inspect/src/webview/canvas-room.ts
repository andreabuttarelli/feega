import { EditorMode } from './editor-mode';

export const COMFORTABLE_CANVAS_PX = 640;

export enum RoomPlan {
  Keep = 'keep',
  CloseLeft = 'close-left',
  OpenLeft = 'open-left'
}

export type Room = { viewport: number; rail: number; left: number; right: number; chat: number; leftOpen: boolean; autoClosed: boolean };

const canvasWith = (room: Room, left: number): number => room.viewport - room.rail - left - room.right - room.chat;

export function roomPlan(room: Room): RoomPlan {
  if (room.leftOpen) {
    return room.chat > 0 && canvasWith(room, room.left) < COMFORTABLE_CANVAS_PX ? RoomPlan.CloseLeft : RoomPlan.Keep;
  }

  const roomy = room.chat === 0 || canvasWith(room, room.left) >= COMFORTABLE_CANVAS_PX;

  return room.autoClosed && roomy ? RoomPlan.OpenLeft : RoomPlan.Keep;
}

export const rightYields = (room: Room): boolean => room.chat > 0 && canvasWith(room, room.left) < COMFORTABLE_CANVAS_PX;

export type RightState = { yielding: boolean; held: boolean; closed: boolean };

export function rightToggled({ yielding, held, closed }: RightState): { held: boolean; closed: boolean } {
  if (yielding) {
    return { held: true, closed: false };
  }
  const nowClosed = held ? true : !closed;

  return { held: held && !nowClosed, closed: nowClosed };
}

const PLACES_WITHOUT_IDLE_PROPERTIES = new Set([EditorMode.Flows, EditorMode.Boards]);

export type RightIdle = { place: EditorMode; selected: boolean; opened: boolean };

export const rightIdle = ({ place, selected, opened }: RightIdle): boolean => PLACES_WITHOUT_IDLE_PROPERTIES.has(place) && !selected && !opened;
