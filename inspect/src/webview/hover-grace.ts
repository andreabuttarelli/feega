export const HOVER_GRACE_MS = 200;

export function hoverGrace(set: (route: string | null) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  return {
    enter(route: string) {
      clearTimeout(timer);
      set(route);
    },
    leave() {
      clearTimeout(timer);
      timer = setTimeout(() => set(null), HOVER_GRACE_MS);
    }
  };
}
