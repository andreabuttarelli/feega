export enum Mode {
  Slide = 'slide',
  Side = 'side'
}

export type Fit = { scale: number; width: number; height: number; lefts: [number, number]; top: number };

type Box = { width: number; height: number };

const GAP = 16;

const roomOf = (mode: Mode, room: Box): number => (mode === Mode.Side ? (room.width - GAP) / 2 : room.width);

const leftsOf = (mode: Mode, room: Box, shown: number): [number, number] => {
  if (mode === Mode.Side) {
    const first = room.width / 2 - GAP / 2 - shown;

    return [first, first + shown + GAP];
  }
  const middle = (room.width - shown) / 2;

  return [middle, middle];
};

export function fitPage(mode: Mode, room: Box, width: number): Fit {
  const scale = Math.min(1, roomOf(mode, room) / width);

  return { scale, width, height: room.height / scale, lefts: leftsOf(mode, room, width * scale), top: 0 };
}

export function fitPicture(mode: Mode, room: Box, size: Box): Fit {
  const scale = Math.min(1, roomOf(mode, room) / size.width, room.height / size.height);

  return { scale, width: size.width, height: size.height, lefts: leftsOf(mode, room, size.width * scale), top: (room.height - size.height * scale) / 2 };
}
