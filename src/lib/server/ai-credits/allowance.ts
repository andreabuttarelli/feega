export const PRO_ALLOWANCE_USD = 3;
export const TEAM_ALLOWANCE_USD_PER_EDITOR = 5;

const SOLO_SEATS = 1;

export const allowanceUsd = (seats: number): number => (seats <= SOLO_SEATS ? PRO_ALLOWANCE_USD : seats * TEAM_ALLOWANCE_USD_PER_EDITOR);
