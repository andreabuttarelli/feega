import { Meter, type Mood } from '../swarm/mood';
import type { PersonaSpec } from '../swarm/command';
import { Screen } from '../webview/swarm-scenario';
import { Device, avatarSeedOf, type BuyerPersona, type Level } from './persona';

type ByLevel<T> = Record<Level, T>;

type Row = { meter: Meter; start: ByLevel<number> } | { brief: ByLevel<string> };

export const MAPPING = {
  patience: { meter: Meter.Patience, start: { 1: 20, 2: 40, 3: 60, 4: 75, 5: 90 } },
  techSavvy: { meter: Meter.Confusion, start: { 5: 4, 4: 8, 3: 15, 2: 25, 1: 35 } },
  priceSensitivity: {
    brief: {
      1: 'Price barely matters: call anything near what you would pay cheap or fair.',
      2: 'Price matters a little: call a price fair if it is near what you would pay.',
      3: 'Price matters: cheap under what you would pay, fair near it, expensive above it.',
      4: 'Price matters a lot: call anything above what you would pay expensive.',
      5: 'Price is decisive: expect expensive, and call it fair only when it is clearly under what you would pay.'
    }
  }
} as const satisfies Record<string, Row>;

export const SCREENS: Record<Device, Screen> = {
  [Device.Desktop]: Screen.Desktop,
  [Device.Tablet]: Screen.Desktop,
  [Device.Phone]: Screen.Phone
};

const NEUTRAL: Mood = { patience: 70, satisfaction: 50, frustration: 10, confusion: 10 };

export const screenOf = (device: Device): Screen => SCREENS[device];

export function moodOf(persona: BuyerPersona): Mood {
  return {
    ...NEUTRAL,
    [MAPPING.patience.meter]: MAPPING.patience.start[persona.patience],
    [MAPPING.techSavvy.meter]: MAPPING.techSavvy.start[persona.techSavvy]
  };
}

export function briefOf(persona: BuyerPersona): string {
  const lines = [
    `${persona.name}, ${persona.role}${persona.companyType ? ` at ${persona.companyType}` : ''}.`,
    persona.goals && `Goals: ${persona.goals}`,
    persona.frustrations && `Frustrations: ${persona.frustrations}`,
    persona.wouldPay && `Would pay: ${persona.wouldPay}.`,
    MAPPING.priceSensitivity.brief[persona.priceSensitivity],
    persona.notes && `Notes: ${persona.notes}`
  ];

  return lines.filter(Boolean).join('\n');
}

export const specOf = (persona: BuyerPersona): PersonaSpec & { mood: Mood; brief: string; seed: string } => ({
  name: persona.name,
  goal: persona.goals.split('\n')[0].trim() || `Do what a ${persona.role} came here to do`,
  device: screenOf(persona.device),
  mood: moodOf(persona),
  brief: briefOf(persona),
  seed: avatarSeedOf(persona)
});
