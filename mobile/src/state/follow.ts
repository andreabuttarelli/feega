const NEAR_END_PX = 80;

export type Scroll = { offset: number; content: number; viewport: number };

type Moved = { before: boolean; scroll: Scroll; dragging: boolean };

export const nextFollowing = ({ before, scroll, dragging }: Moved): boolean => (dragging || !before ? follows(scroll) : true);

export const jumpShown = ({ following, rows }: { following: boolean; rows: number }): boolean => !following && rows > 0;

export const follows =({ offset, content, viewport }: Scroll): boolean => content - (offset + viewport) <= NEAR_END_PX;

const AT_FIRST_SHOWN = { minIndexForVisible: 0 };

export const anchorOf = ({ away }: { away: boolean }) => (away ? AT_FIRST_SHOWN : undefined);
