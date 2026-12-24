export enum VoiceIntent {
  Stop = 'stop',
  Undo = 'undo',
  Yes = 'yes',
  No = 'no'
}

export enum Pending {
  Question = 'question',
  Card = 'card',
  Publish = 'publish',
  Delete = 'delete',
  Permission = 'permission'
}

export enum VoiceStep {
  Act = 'act',
  Send = 'send',
  NeedsTap = 'needs-tap',
  Nothing = 'nothing'
}

export type VoiceContext = { working: boolean; pending: Pending | null };

export type VoiceStepResult = { step: VoiceStep.Act; intent: VoiceIntent } | { step: VoiceStep.Send; text: string } | { step: VoiceStep.NeedsTap } | { step: VoiceStep.Nothing };

enum When {
  Always = 'always',
  Working = 'working',
  Idle = 'idle',
  Pending = 'pending'
}

type Row = { intent: VoiceIntent | null; when: When; phrases: string[] };

const TABLE: Row[] = [
  { intent: VoiceIntent.Stop, when: When.Working, phrases: ['stop', 'fermati', 'ferma', 'basta', 'annulla', 'cancel'] },
  { intent: null, when: When.Idle, phrases: ['stop', 'fermati', 'ferma', 'basta'] },
  { intent: VoiceIntent.Undo, when: When.Always, phrases: ['undo', 'torna indietro'] },
  { intent: VoiceIntent.Undo, when: When.Idle, phrases: ['annulla', 'cancel'] },
  { intent: VoiceIntent.Yes, when: When.Pending, phrases: ['yes', 'yeah', 'ok', 'okay', 'go ahead', 'do it', 'yes go ahead', 'yes do it', 'si', 'si vai', 'vai', 'fallo', 'procedi', 'confermo'] },
  { intent: VoiceIntent.No, when: When.Pending, phrases: ['no', 'nope', 'never mind', 'non farlo', 'lascia stare'] }
];

const TAP_ONLY_PHRASES = new Set(['publish', 'pubblica', 'delete', 'elimina', 'cancella']);
const TAP_ONLY_PENDING = new Set([Pending.Publish, Pending.Delete, Pending.Permission]);

const normalised = (said: string) =>
  said
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function applies(when: When, context: VoiceContext): boolean {
  if (when === When.Working) {
    return context.working;
  }
  if (when === When.Idle) {
    return !context.working;
  }
  if (when === When.Pending) {
    return context.pending !== null;
  }

  return true;
}

export function voiceStepOf(said: string, context: VoiceContext): VoiceStepResult {
  const phrase = normalised(said);
  if (!phrase) {
    return { step: VoiceStep.Nothing };
  }
  if (TAP_ONLY_PHRASES.has(phrase)) {
    return { step: VoiceStep.NeedsTap };
  }
  const row = TABLE.find((candidate) => candidate.phrases.includes(phrase) && applies(candidate.when, context));
  if (!row) {
    return { step: VoiceStep.Send, text: said.trim() };
  }
  if (row.intent === null) {
    return { step: VoiceStep.Nothing };
  }
  if (context.pending !== null && TAP_ONLY_PENDING.has(context.pending) && row.when === When.Pending) {
    return { step: VoiceStep.NeedsTap };
  }

  return { step: VoiceStep.Act, intent: row.intent };
}

const COMMAND_PHRASES = new Set([...TAP_ONLY_PHRASES, ...TABLE.flatMap((row) => row.phrases)]);

export const isCommandPhrase = (said: string) => COMMAND_PHRASES.has(normalised(said));
