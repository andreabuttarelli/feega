export enum TalkKind {
  Select = 'select',
  Camera = 'camera',
  Route = 'route',
  Device = 'device',
  Click = 'click',
  Edit = 'edit'
}

type Stamped<T> = T & { t: number };

export type TalkEvent =
  | Stamped<{ kind: TalkKind.Select; source: string; label: string }>
  | Stamped<{ kind: TalkKind.Camera; x: number; y: number; zoom: number }>
  | Stamped<{ kind: TalkKind.Route; route: string }>
  | Stamped<{ kind: TalkKind.Device; device: string }>
  | Stamped<{ kind: TalkKind.Click; x: number; y: number }>
  | Stamped<{ kind: TalkKind.Edit; source: string; text: string }>;

export type Noted = TalkEvent extends infer E ? (E extends TalkEvent ? Omit<E, 't'> : never) : never;

export const GESTURE_MS = 250;

export function timelineRecorder(clock: () => number) {
  let began: number | null = null;
  let list: TalkEvent[] = [];

  return {
    start() {
      began = clock();
      list = [];
    },

    note(event: Noted) {
      if (began === null) {
        return;
      }
      const stamped = { ...event, t: clock() - began } as TalkEvent;
      const last = list.at(-1);
      if (stamped.kind === TalkKind.Camera && last?.kind === TalkKind.Camera && stamped.t - last.t < GESTURE_MS) {
        list[list.length - 1] = stamped;
        return;
      }
      list.push(stamped);
    },

    stop(): TalkEvent[] {
      began = null;

      return [...list];
    },

    events: (): TalkEvent[] => [...list]
  };
}
