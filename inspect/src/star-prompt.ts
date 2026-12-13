export const STAR_URL = 'https://github.com/andreabuttarelli/feega';

export type StarState = { allowed: boolean; done: boolean; edited: boolean };

export const starVisible = ({ allowed, done, edited }: StarState): boolean => allowed && edited && !done;
