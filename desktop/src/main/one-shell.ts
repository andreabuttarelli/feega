import { SeatRole, type DeskSeat, type SeatBox, type SeatRoom, type SeatSize } from '../../../inspect/src/webview/project-menu';

export enum Front {
  Page = 'page',
  Talk = 'talk'
}

export type Placed = { id: string; box: SeatBox | null };

type Seats = { shell: string; page: string };

const same = (one: Seats | null, other: Seats | null) => one?.shell === other?.shell && one?.page === other?.page;

const isSize = (size?: SeatSize): size is SeatSize => [size?.w, size?.h].every((px) => Number.isFinite(px) && px! > 0);

const isBox = (box?: SeatBox): box is SeatBox => isSize(box) && [box.x, box.y].every(Number.isFinite);

export const boxIn = (placed: Placed, room: SeatRoom | null, size: SeatSize): SeatBox => {
  const { box } = placed;
  if (!box || !room) {
    return { x: 0, y: 0, ...size };
  }

  return { x: box.x, y: box.y, w: Math.max(0, box.w + size.w - room.size.w), h: Math.max(0, box.h + size.h - room.size.h) };
};

export const roomFrom = (text: string): SeatRoom | null => {
  try {
    const { page, over, size } = JSON.parse(text) as Partial<SeatRoom>;

    return isBox(page) && isSize(size) ? { page, over: over === true, size } : null;
  } catch {
    return null;
  }
};

export const oneShell = () => {
  let want: Seats | null = null;
  let shown: Seats | null = null;
  let room: SeatRoom | null = null;
  let away = true;

  const layers = (seats: Seats, over: boolean): Placed[] => {
    const shell = { id: seats.shell, box: null };
    if (seats.shell === seats.page) {
      return [shell];
    }
    const guest = { id: seats.page, box: room!.page };

    return over ? [guest, shell] : [shell, guest];
  };

  const stack = (): Placed[] => {
    if (away || !want) {
      return [];
    }
    const next = layers(want, room?.over ?? false);
    if (!shown || same(want, shown)) {
      return next;
    }
    const top = want.shell === shown.page ? [{ id: shown.shell, box: null }] : layers(shown, false);

    return [...next.filter((one) => !top.some((other) => other.id === one.id)), ...top];
  };

  return {
    stack,
    roomNow: () => room,
    show(id: string, front: Front) {
      const shell = front === Front.Page && !away && room && want ? want.shell : id;
      want = { shell, page: id };
      shown = away ? want : shown;
      away = false;
    },
    home() {
      away = true;
      shown = null;
    },
    settle() {
      shown = want;
    },
    settled: () => away || same(want, shown),
    shell: () => want?.shell ?? null,
    drop(id: string) {
      if (want?.shell === id) {
        want = want.page === id ? null : { shell: want.page, page: want.page };
      }
      shown = want && shown;
    },
    room(from: string | null, next: SeatRoom): boolean {
      if (!want || from !== want.shell) {
        return false;
      }
      room = next;

      return want.page !== want.shell;
    },
    seatOf(id: string): DeskSeat | undefined {
      if (!want) {
        return undefined;
      }
      const shells = [want.shell, shown?.shell];
      const covered = id === want.shell && want.page !== id && shown?.page !== id;

      return { role: shells.includes(id) ? SeatRole.Shell : SeatRole.Guest, page: want.page, covered };
    }
  };
};
