const FLAG = 'CARRY_ON';
const ON = '1';

export const carryOnEnabled = (env: Record<string, string | undefined>): boolean => env[FLAG] === ON;
