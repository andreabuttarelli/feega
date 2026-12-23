import type { StopBecause } from '../lease/host';

export type Words = { title: string; text: string; canStay: boolean };

const SECONDS_PER_MINUTE = 60;
const MINUTES_IN_SECONDS_FROM = 2 * SECONDS_PER_MINUTE;

const timeOf = (seconds: number): string => (seconds >= MINUTES_IN_SECONDS_FROM ? `${Math.ceil(seconds / SECONDS_PER_MINUTE)} minutes` : `${seconds} seconds`);

export function stillThereWords(seconds: number, because: StopBecause): Words {
  if (because === 'cap') {
    return { title: 'Team limit reached.', text: `This project goes to sleep in ${timeOf(seconds)}. Feega saves your work first.`, canStay: false };
  }

  return { title: 'Still there?', text: `Your project goes to sleep in ${seconds} seconds.`, canStay: true };
}
