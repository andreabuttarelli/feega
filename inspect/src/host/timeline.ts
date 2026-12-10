export enum TimelineMode {
  Hidden = 'hidden',
  Shown = 'shown'
}

export const timelineModeOf = (env: NodeJS.ProcessEnv): TimelineMode => (env.FEEGA_DEBUG === '1' ? TimelineMode.Shown : TimelineMode.Hidden);

export function timeline(log: (line: string) => void, mode: TimelineMode) {
  const begun = Date.now();
  let last = begun;
  const marks: string[] = [];
  return {
    mark: (stage: string) => {
      const now = Date.now();
      marks.push(`${stage} ${now - last}ms`);
      last = now;
    },
    done: (how: string) => {
      if (mode === TimelineMode.Shown) {
        log(`feega timeline (${how}): ${marks.join(', ')}, total ${Date.now() - begun}ms\n`);
      }
    }
  };
}
