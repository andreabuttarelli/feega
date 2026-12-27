const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;
const DAYS_UP_TO = 14;

export const agoOf = (at: number, now: number): string => {
  const days = Math.floor((now - at) / DAY_MS);
  if (days < 1) {
    return 'today';
  }
  if (days === 1) {
    return 'yesterday';
  }

  return days < DAYS_UP_TO ? `${days} days ago` : `${Math.floor(days / WEEK_DAYS)} weeks ago`;
};
