const TENTH = 10;

export const px = (value: number): number => Math.round(value * TENTH) / TENTH;
