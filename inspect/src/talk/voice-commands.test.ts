import { describe, expect, it } from 'vitest';
import { Pending, VoiceIntent, VoiceStep, isCommandPhrase, voiceStepOf, type VoiceContext } from './voice-commands';

const idle: VoiceContext = { working: false, pending: null };
const working: VoiceContext = { working: true, pending: null };
const asked = (pending: Pending): VoiceContext => ({ working: true, pending });

type Row = { name: string; said: string; context: VoiceContext; expected: ReturnType<typeof voiceStepOf> };

const act = (intent: VoiceIntent) => ({ step: VoiceStep.Act, intent }) as const;
const send = (text: string) => ({ step: VoiceStep.Send, text }) as const;
const tap = { step: VoiceStep.NeedsTap } as const;
const nothing = { step: VoiceStep.Nothing } as const;

const rows: Row[] = [
  { name: 'stop while working stops', said: 'stop', context: working, expected: act(VoiceIntent.Stop) },
  { name: 'fermati while working stops', said: 'Fermati.', context: working, expected: act(VoiceIntent.Stop) },
  { name: 'annulla while working stops', said: 'annulla', context: working, expected: act(VoiceIntent.Stop) },
  { name: 'annulla while idle undoes', said: 'annulla', context: idle, expected: act(VoiceIntent.Undo) },
  { name: 'undo undoes', said: 'Undo!', context: idle, expected: act(VoiceIntent.Undo) },
  { name: 'undo while working undoes', said: 'undo', context: working, expected: act(VoiceIntent.Undo) },
  { name: 'stop while idle does nothing', said: 'stop', context: idle, expected: nothing },
  { name: 'yes answers a pending question', said: 'yes', context: asked(Pending.Question), expected: act(VoiceIntent.Yes) },
  { name: 'sì, vai answers a pending question', said: 'Sì, vai.', context: asked(Pending.Question), expected: act(VoiceIntent.Yes) },
  { name: 'si vai without the accent answers too', said: 'si vai', context: asked(Pending.Card), expected: act(VoiceIntent.Yes) },
  { name: 'no declines a pending card', said: 'no', context: asked(Pending.Card), expected: act(VoiceIntent.No) },
  { name: 'yes with nothing pending is a message', said: 'yes', context: working, expected: send('yes') },
  { name: 'yes to a publish needs a tap', said: 'yes', context: asked(Pending.Publish), expected: tap },
  { name: 'yes to a delete needs a tap', said: 'sì', context: asked(Pending.Delete), expected: tap },
  { name: 'yes to a permission needs a tap', said: 'yes go ahead', context: asked(Pending.Permission), expected: tap },
  { name: 'no to a permission needs a tap', said: 'no', context: asked(Pending.Permission), expected: tap },
  { name: 'publish by voice needs a tap', said: 'pubblica', context: idle, expected: tap },
  { name: 'delete by voice needs a tap', said: 'delete', context: idle, expected: tap },
  { name: 'a correction while working is a message to queue', said: 'no, more to the left', context: working, expected: send('no, more to the left') },
  { name: 'a longer sentence starting with stop is a message', said: 'stop making it so big', context: working, expected: send('stop making it so big') },
  { name: 'plain speech is a message', said: 'make this bigger', context: idle, expected: send('make this bigger') },
  { name: 'empty speech does nothing', said: '   ', context: idle, expected: nothing }
];

describe('what a spoken turn does', () => {
  it.each(rows)('$name', ({ said, context, expected }) => {
    expect(voiceStepOf(said, context)).toEqual(expected);
  });
});

describe('which short phrases are commands', () => {
  it.each(['stop', 'Fermati.', 'sì, vai', 'undo', 'annulla', 'Yes!'])('%s is one', (said) => {
    expect(isCommandPhrase(said)).toBe(true);
  });

  it.each(['make this bigger', 'bigger', 'no, more to the left'])('%s is not', (said) => {
    expect(isCommandPhrase(said)).toBe(false);
  });
});
