export type LastSession = { openDirs: string[]; activeDir: string | null; sessionSaved?: boolean; recents?: { dir: string }[] };

export type ReopenPlan = { dirs: string[]; active: string | null };

export function reopenPlan(session: LastSession, exists: (dir: string) => boolean): ReopenPlan {
  const recent = !session.sessionSaved && session.openDirs.length === 0 ? session.recents?.find((one) => exists(one.dir)) : undefined;
  const dirs = recent ? [recent.dir] : session.openDirs.filter(exists);
  const home = session.sessionSaved === true && session.activeDir === null;
  const active = home ? null : session.activeDir !== null && dirs.includes(session.activeDir) ? session.activeDir : (dirs[0] ?? null);
  return { dirs, active };
}
