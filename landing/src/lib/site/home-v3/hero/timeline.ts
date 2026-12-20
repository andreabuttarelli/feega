export const LOOP_MS = 14000;

export enum Channel {
  Issue = 'issue',
  Ask = 'ask',
  Work = 'work',
  ToolA = 'tool-a',
  ToolB = 'tool-b',
  ToolC = 'tool-c',
  DoneA = 'done-a',
  DoneB = 'done-b',
  DoneC = 'done-c',
  Fix = 'fix',
  Reply = 'reply',
  Zoom = 'zoom',
  Deck = 'deck',
  Accept = 'accept'
}

type Edge = readonly [number, number];

type Span = { rise: Edge; fall?: Edge };

const RESET: Edge = [0.9, 0.95];

export const SPANS: Record<Channel, Span> = {
  [Channel.Issue]: { rise: [0.08, 0.12], fall: [0.62, 0.66] },
  [Channel.Ask]: { rise: [0.15, 0.17], fall: RESET },
  [Channel.Work]: { rise: [0.2, 0.22], fall: [0.5, 0.52] },
  [Channel.ToolA]: { rise: [0.23, 0.25], fall: RESET },
  [Channel.ToolB]: { rise: [0.31, 0.33], fall: RESET },
  [Channel.ToolC]: { rise: [0.39, 0.41], fall: RESET },
  [Channel.DoneA]: { rise: [0.28, 0.29], fall: RESET },
  [Channel.DoneB]: { rise: [0.36, 0.37], fall: RESET },
  [Channel.DoneC]: { rise: [0.44, 0.45], fall: RESET },
  [Channel.Fix]: { rise: [0.42, 0.5], fall: [0.92, 0.98] },
  [Channel.Reply]: { rise: [0.5, 0.52], fall: RESET },
  [Channel.Zoom]: { rise: [0.36, 0.52], fall: [0.7, 0.84] },
  [Channel.Deck]: { rise: [0.6, 0.64], fall: [0.89, 0.9] },
  [Channel.Accept]: { rise: [0.78, 0.79], fall: [0.8, 0.81] }
};

export type Frame = Record<Channel, number>;

const STILL_AT = 0.56;

const ease = (x: number): number => (x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2);

const along = (t: number, [from, to]: Edge): number => ease(Math.min(Math.max((t - from) / (to - from), 0), 1));

const channelAt = (t: number, { rise, fall }: Span): number => along(t, rise) * (fall ? 1 - along(t, fall) : 1);

export const frameAt = (t: number): Frame => {
  const channels = Object.values(Channel);

  return Object.fromEntries(channels.map((channel) => [channel, channelAt(t, SPANS[channel])])) as Frame;
};

export const STILL_FRAME: Frame = { ...frameAt(STILL_AT), [Channel.Zoom]: 0, [Channel.Deck]: 0, [Channel.Accept]: 0 };
