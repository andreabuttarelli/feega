import { TalkKind, type TalkEvent } from './timeline';

export type Segment = { text: string; t: number; d: number };

export type TalkInput = { id: string; seconds: number; transcript: string; segments: Segment[]; events: TalkEvent[] };

export const TALKS_DIR = '.feega/talks';

const NO_SPEECH = 'No speech was recognised. The timeline below is all there is.';

const clock = (ms: number) => {
  const total = Math.floor(ms / 1000);

  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

const num = (value: number) => String(Math.round(value * 100) / 100);

const WORDS: Record<TalkKind, (event: any) => string> = {
  [TalkKind.Select]: (e) => `selected ${e.label} (${e.source})`,
  [TalkKind.Camera]: (e) => `camera x ${num(e.x)} y ${num(e.y)} zoom ${num(e.zoom)}`,
  [TalkKind.Route]: (e) => `page ${e.route}`,
  [TalkKind.Device]: (e) => `device ${e.device}`,
  [TalkKind.Click]: (e) => `click on canvas at ${num(e.x)}, ${num(e.y)}`,
  [TalkKind.Edit]: (e) => `edited text in ${e.source}: "${e.text}"`
};

const line = (event: TalkEvent) => `${clock(event.t)} ${WORDS[event.kind](event)}`;

const selectionAt = (events: TalkEvent[], t: number): string | null => {
  const chosen = events.filter((e) => e.kind === TalkKind.Select && e.t <= t).at(-1);

  return chosen && chosen.kind === TalkKind.Select ? `${chosen.label} (${chosen.source})` : null;
};

function spoken({ segments, events }: TalkInput): string[] {
  return segments.flatMap((segment, i) => {
    const from = i === 0 ? 0 : segment.t;
    const until = segments[i + 1]?.t ?? Infinity;
    const around = events.filter((e) => e.t >= from && e.t < until && e.kind !== TalkKind.Select);
    const chosen = selectionAt(events, segment.t + segment.d);

    return [
      `[${clock(segment.t)}] ${segment.text}`,
      ...(chosen ? [`  selection then: ${chosen}`] : []),
      ...around.map((e) => `  ${line(e)}`)
    ];
  });
}

export function talkMessage(input: TalkInput): string {
  const heard = input.segments.length > 0 ? spoken(input) : input.transcript ? [input.transcript, '', 'Timeline:', ...input.events.map(line)] : [NO_SPEECH, '', 'Timeline:', ...input.events.map(line)];

  return [
    `Voice note from the user, recorded while they worked in the editor (${clock(input.seconds * 1000)}). They may say "this one", "here" or "that": resolve each with the selection shown under the sentence.`,
    '',
    'Transcript:',
    ...heard,
    '',
    `Recording and full timeline: ${TALKS_DIR}/${input.id}/`,
    'You are the Designer. Do the work, or hand the part that is not yours to the teammate whose role fits, with feega_message_agent (roster from feega_team).'
  ].join('\n');
}
