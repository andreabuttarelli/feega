const NEAR_END_PX = 80;

export type Scroll = { offset: number; content: number; viewport: number };

export const follows = ({ offset, content, viewport }: Scroll): boolean => content - (offset + viewport) <= NEAR_END_PX;
