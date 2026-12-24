import type { StageCard, StagePicture, StageSpot } from './home-bridge';
import type { Camera } from './work-memory';

const LABEL_PX = 26;
const MIN_PX = 24;
const MAX_CARDS = 3;
const FRAME = '[data-testid=canvas-frame]';
const LIVE = 'iframe[data-ready=true]';

export type Box = { left: number; top: number; right: number; bottom: number };

export function spotIn(stage: Box, frame: Box): StageSpot | null {
  const left = Math.max(stage.left, Math.floor(frame.left));
  const top = Math.max(stage.top, Math.floor(frame.top) - LABEL_PX);
  const right = Math.min(stage.right, Math.ceil(frame.right));
  const bottom = Math.min(stage.bottom, Math.ceil(frame.bottom));
  const w = right - left;
  const h = bottom - top;

  return w < MIN_PX || h < MIN_PX ? null : { x: left - stage.left, y: top - stage.top, w, h, left, top };
}

export function stageSpots(root: Document): StageSpot[] {
  const stage = root.querySelector('[data-testid=chat-stage]')?.getBoundingClientRect();
  if (!stage) {
    return [];
  }

  return [...root.querySelectorAll(FRAME)]
    .filter((frame) => frame.querySelector(LIVE))
    .flatMap((frame) => spotIn(stage, frame.getBoundingClientRect()) ?? [])
    .slice(0, MAX_CARDS);
}

export const stageKey = (route: string, camera: Camera | undefined, stage: { w: number; h: number }): string => [route, stage.w, stage.h, ...(camera ? [camera.scale.toFixed(3), Math.round(camera.x), Math.round(camera.y)] : [])].join('|');

export const stageSize = (root: Document) => {
  const box = root.querySelector('[data-testid=chat-stage]')?.getBoundingClientRect();

  return { w: Math.round(box?.width ?? 0), h: Math.round(box?.height ?? 0) };
};

export const cardsFor = (picture: StagePicture | null | undefined, key: string): StageCard[] => (picture?.key === key ? picture.cards : []);

export const stageLive = (root: Document): boolean => {
  const live = root.querySelector(`${FRAME} ${LIVE}`);

  return live !== null && getComputedStyle(live).opacity === '1';
};
