import { PhoneState } from '../host/phone-port';

export const PHONE_WORDS: Record<PhoneState, string> = {
  [PhoneState.Closed]: 'Getting your code…',
  [PhoneState.Ready]: 'Scan it with the Feega app, or the iPhone Camera. It works once, for two minutes. Use the same Feega account on the phone.',
  [PhoneState.SignIn]: 'Sign in to Feega, then connect your phone with the same account.',
  [PhoneState.Off]: 'Phone access is off for this computer. Turn it on to show a new code.',
  [PhoneState.Unavailable]: 'Feega could not change phone access just now. Try again in a minute.'
};

export const BROWSERS_WORDS = 'This turns phone access off for this computer, so every phone and browser is cut. Press Your phone again to turn it back on.';
