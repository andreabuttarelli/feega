const KEY_PREFIX = 'feega.picture.day.';
const DAY_LENGTH = 10;

export const todayOf = (now: Date = new Date()): string => now.toISOString().slice(0, DAY_LENGTH);

export function pictureDays(project: string) {
  const key = `${KEY_PREFIX}${project}`;

  return {
    today: () => todayOf(),
    lastDay: (): string | null => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    markDay: (day: string): void => {
      try {
        localStorage.setItem(key, day);
      } catch {
        return;
      }
    }
  };
}
