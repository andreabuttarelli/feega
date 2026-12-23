import { PhoneOutcome } from './outcome';

export enum Local {
  NotALink = 'not_a_link',
  NoCamera = 'no_camera',
  Network = 'network'
}

export type Trouble = Exclude<PhoneOutcome, PhoneOutcome.Ready> | Local;

export const TROUBLE_WORDS: Record<Trouble, string> = {
  [PhoneOutcome.OtherAccount]: 'This computer belongs to another Feega account. Sign in with the account it uses, then scan again.',
  [PhoneOutcome.AccessOff]: 'Phone access is off on this computer. Run npx feega pair there again.',
  [PhoneOutcome.Removed]: 'This computer was removed from your account. Run npx feega pair there to add it again.',
  [PhoneOutcome.NotReady]: 'This computer is not ready yet. Run npx feega pair there again.',
  [PhoneOutcome.KeyMismatch]: 'This code does not match your computer. Scan the code on its screen again.',
  [PhoneOutcome.Offline]: 'Your computer is off or asleep. Wake it and open Feega, or work in Cloud.',
  [PhoneOutcome.Unavailable]: 'Feega could not reach your computer just now. Try again in a minute.',
  [Local.NotALink]: 'That is not a Feega link. Paste the whole link your computer shows.',
  [Local.NoCamera]: 'This page cannot use the camera. Open the Camera app and point it at the code.',
  [Local.Network]: 'No connection. Check your signal and try again.'
};

export const PLATFORM_NOUN: Record<string, string> = { darwin: 'Mac', win32: 'PC', linux: 'computer' };

export const nounOf = (platform: string | null): string => (platform ? (PLATFORM_NOUN[platform] ?? 'computer') : 'computer');
