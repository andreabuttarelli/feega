export enum Device {
  Desktop = 'desktop',
  Phone = 'phone'
}

export type Persona = {
  readonly name: string;
  readonly face: number;
  readonly device: Device;
  readonly goal: string;
  readonly result: string;
  readonly mood: number;
  readonly patience: number;
  readonly seconds: number;
  readonly clicks: number;
  readonly pages: number;
  readonly wouldBuy: boolean;
  readonly confidence: number;
  readonly moodTrail: readonly number[];
};

export const PERSONAS_HEADING = 'example report';

export const PERSONAS_LEAD = 'This is what each AI user brings back. Names and numbers below are made up to show what gets measured.';

export const PERSONAS_CAPTION = 'sample data';

export const USER_TEST_PERSONAS: readonly Persona[] = [
  { name: 'Ada', face: 0, device: Device.Desktop, goal: 'find pricing', result: 'stuck on the pricing toggle', mood: 38, patience: 62, seconds: 94, clicks: 11, pages: 4, wouldBuy: false, confidence: 71, moodTrail: [70, 64, 55, 41, 30, 38] },
  { name: 'Bo', face: 1, device: Device.Phone, goal: 'download', result: 'found the download link in 12s', mood: 86, patience: 35, seconds: 12, clicks: 3, pages: 1, wouldBuy: true, confidence: 88, moodTrail: [60, 72, 80, 84, 86, 86] },
  { name: 'Cleo', face: 2, device: Device.Phone, goal: 'sign up', result: 'signed up in 40s', mood: 74, patience: 48, seconds: 40, clicks: 7, pages: 3, wouldBuy: true, confidence: 64, moodTrail: [66, 58, 52, 60, 70, 74] },
  { name: 'Dev', face: 0, device: Device.Desktop, goal: 'compare plans', result: 'gave up on the plan table', mood: 22, patience: 28, seconds: 151, clicks: 19, pages: 6, wouldBuy: false, confidence: 82, moodTrail: [62, 50, 36, 28, 20, 22] },
  { name: 'Eve', face: 1, device: Device.Desktop, goal: 'read the docs', result: 'read three pages and left a note', mood: 68, patience: 81, seconds: 212, clicks: 14, pages: 7, wouldBuy: true, confidence: 53, moodTrail: [55, 61, 49, 63, 66, 68] },
  { name: 'Fay', face: 2, device: Device.Phone, goal: 'check refunds', result: 'could not find the refund page', mood: 31, patience: 44, seconds: 77, clicks: 9, pages: 5, wouldBuy: false, confidence: 59, moodTrail: [58, 49, 40, 33, 28, 31] }
];
