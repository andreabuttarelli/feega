import { PhoneState } from '../host/phone-port';

export const PHONE_WORDS: Record<PhoneState, string> = {
  [PhoneState.Closed]: 'Getting your code…',
  [PhoneState.Ready]: "Point your iPhone's camera at this. Use the same Feega account on the phone.",
  [PhoneState.SignIn]: 'Sign in to Feega, then connect your phone with the same account.',
  [PhoneState.Off]: 'Phone access is off for this computer. Turn it on to show a new code.',
  [PhoneState.Unavailable]: 'Feega could not change phone access just now. Try again in a minute.'
};

export const CONNECTED_WORDS = "It opens what's on this computer, from anywhere, while Feega is open here.";

export const BROWSERS_WORDS = 'turns off phone access for this computer, the app too';

export const CODE_LIFE_MS = 120_000;

const LIVE_MS = 120_000;
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const SECOND_MS = 1000;
const SECONDS_PER_MINUTE = 60;
const PAD = 2;

export function countdownOf(leftMs: number): string {
  const seconds = Math.max(0, Math.ceil(leftMs / SECOND_MS));

  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${String(seconds % SECONDS_PER_MINUTE).padStart(PAD, '0')}`;
}

export function seenLine(lastUsedAt: number | null, now: number): { live: boolean; text: string } {
  if (lastUsedAt === null) {
    return { live: false, text: 'added, not used yet' };
  }

  const ago = now - lastUsedAt;
  if (ago <= LIVE_MS) {
    return { live: true, text: 'connected now' };
  }

  return { live: false, text: ago < HOUR_MS ? `seen ${Math.round(ago / MINUTE_MS)} min ago` : `seen ${Math.round(ago / HOUR_MS)} h ago` };
}
