import { gradeRate, type Grade } from './retention-benchmarks';

export enum Population {
  Any = 'any',
  Edit = 'edit'
}

export type StickinessRaw = { population: Population; dau: number; wau: number; mau: number };

export type StickinessRow = StickinessRaw & { label: string; dauMau: number | null; wauMau: number | null; grade: Grade | null };

export const LABEL: Record<Population, string> = {
  [Population.Any]: 'Any activity',
  [Population.Edit]: 'Edited code'
};

export const DAU_MAU_BAND = { good: [20, 40] as [number, number], great: 40 };

export const STICKINESS_RULE = 'Developer tools: DAU/MAU 20% good, above 40% great';

const PERCENT = 100;

const share = (part: number, whole: number) => (whole === 0 ? null : Math.round((part / whole) * PERCENT * 10) / 10);

export const stickinessRows = (raw: StickinessRaw[]): StickinessRow[] =>
  raw.map((one) => {
    const dauMau = share(one.dau, one.mau);

    return { ...one, label: LABEL[one.population], dauMau, wauMau: share(one.wau, one.mau), grade: dauMau === null ? null : gradeRate(dauMau, DAU_MAU_BAND) };
  });
