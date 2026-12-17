export const PATIENCE_MS = 1500;

export type Geometry = { width: number; height: number; dpr: number; scrollY: number; scheme: 'light' | 'dark' };

export enum Reveal {
  Now = 'now',
  Wait = 'wait'
}

type RevealAsk = { picture: boolean; snapshot: Geometry | undefined; live: Geometry; waitedMs: number; visible: boolean; moving: boolean };

export const sameGeometry = (a: Geometry | undefined, b: Geometry): boolean => a !== undefined && a.width === b.width && a.height === b.height && a.dpr === b.dpr && a.scrollY === b.scrollY && a.scheme === b.scheme;

export function revealOf({ picture, snapshot, live, waitedMs, visible, moving }: RevealAsk): Reveal {
  if (picture && visible && moving) {
    return Reveal.Wait;
  }

  if (!picture || snapshot === undefined || sameGeometry(snapshot, live) || waitedMs >= PATIENCE_MS) {
    return Reveal.Now;
  }

  return Reveal.Wait;
}

export const retakeNeeded = (snapshot: Geometry | undefined, live: Geometry): boolean => !sameGeometry(snapshot, live);
