import { Scope } from '@feega/live-edit/scoped-rule';
import { LiveProp } from '@feega/live-edit/live-fields';
import { Approver, Gate, HOST_WAIT_GAVE_UP, HOST_WAIT_MS, HOST_WAIT_NOTICE, ImpactKind, ToHost, type ApplyAsk, type EditAsk, type HostMessage, type Impact, type ToView, type ViewMessage } from '../messages';
import { SettingKey } from '../settings';
import type { DiffFile } from '../host/diff-preview';

export type Held = { ask: EditAsk | ApplyAsk; reason: string; files: DiffFile[]; by?: string };

export const heldOf = ({ ask, reason, files, by }: Extract<ViewMessage, { kind: ToView.Preview | ToView.PropsPreview }>): Held => ({ ask, reason, files, by: by?.approver === Approver.Self ? undefined : by?.name });

const isStyleAsk = (ask: EditAsk | ApplyAsk): ask is EditAsk => 'prop' in ask && ask.prop !== LiveProp.Text && ask.prop !== LiveProp.Class;

export const applyMessage = (held: Held): HostMessage => ('prop' in held.ask ? { kind: ToHost.Edit, ask: held.ask, gate: Gate.Apply } : { kind: ToHost.ApplyProps, ask: held.ask, gate: Gate.Apply });

export function allMessage(held: Held): HostMessage {
  const message = applyMessage(held);
  if (message.kind !== ToHost.Edit || !isStyleAsk(message.ask) || message.ask.cls) {
    return message;
  }

  return { ...message, ask: { ...message.ask, scope: Scope.Class } };
}

export const muteMessage = (): HostMessage => ({ kind: ToHost.Setting, key: SettingKey.PreviewUnknown, value: false });

export const summaryOf = (files: DiffFile[]): string => files.map((f) => `${f.path}:${f.line}`).join(', ');

export function elementMessage(held: Held): HostMessage | null {
  if (!isStyleAsk(held.ask)) {
    return null;
  }
  const { cls: _cls, ...ask } = held.ask;

  return { kind: ToHost.Edit, ask: { ...ask, scope: Scope.Element }, gate: Gate.Apply };
}

const NOUN: Record<LiveProp, string> = {
  [LiveProp.Text]: 'text',
  [LiveProp.Color]: 'colour',
  [LiveProp.Fill]: 'fill',
  [LiveProp.FontSize]: 'size',
  [LiveProp.FontWeight]: 'weight',
  [LiveProp.Padding]: 'spacing',
  [LiveProp.Margin]: 'spacing',
  [LiveProp.Gap]: 'spacing',
  [LiveProp.Radius]: 'corner',
  [LiveProp.Class]: 'style'
};

const GENERIC_NOUN = 'change';

export type PhoneWords = { sentence: string; all: string; here: string | null };

const places = (n: number) => `${n} places`;

const reachOf = (impact: Impact | null): number | null => (impact?.kind === ImpactKind.Class ? impact.elements : impact?.kind === ImpactKind.Token ? impact.places : null);

export function phoneWords(held: Held, impact: Impact | null): PhoneWords {
  const noun = 'prop' in held.ask ? NOUN[held.ask.prop] : GENERIC_NOUN;
  const reach = reachOf(impact);
  const sentence = reach !== null && reach > 1 ? `This ${noun} is used in ${places(reach)}.` : `This ${noun} may be used in other places.`;

  return { sentence, all: 'Change all', here: elementMessage(held) ? 'Only here' : null };
}

export type PhoneAsking = { words: PhoneWords; leaving: boolean; onall: () => void; onhere: () => void; oncancel: () => void };

type HostWaitDeps = { set: (run: () => void, ms: number) => void; current: () => string | undefined; goBack: () => void; say: (text: string) => void };

export function hostWait({ set, current, goBack, say }: HostWaitDeps) {
  const giveUp = () => {
    if (current() !== HOST_WAIT_NOTICE) {
      return;
    }
    goBack();
    say(HOST_WAIT_GAVE_UP);
  };

  return { start: () => set(giveUp, HOST_WAIT_MS) };
}

const placeOf = (held: Held): string => ('prop' in held.ask ? held.ask.at : held.ask.usage);

export type HeldLine = { current: Held | null; rest: Held[] };

export function lineUp({ current, rest }: HeldLine, incoming: Held): HeldLine {
  if (!current) {
    return { current: incoming, rest };
  }
  if (placeOf(current) === placeOf(incoming)) {
    return { current: incoming, rest };
  }

  return { current, rest: [...rest.filter((one) => placeOf(one) !== placeOf(incoming)), incoming] };
}

export const afterAnswer = ({ rest }: HeldLine): HeldLine => ({ current: rest[0] ?? null, rest: rest.slice(1) });

export const isElsewhere = (held: Held, pickedAt: string | null): boolean => placeOf(held) !== pickedAt;

const SOURCE_TEXT = /^(.*):(\d+):(\d+)$/;

export function sourceOfHeld(held: Held): { file: string; line: number; col: number } {
  const [, file, line, col] = SOURCE_TEXT.exec(placeOf(held))!;

  return { file, line: Number(line), col: Number(col) };
}
