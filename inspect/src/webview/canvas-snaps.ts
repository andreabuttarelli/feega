import type { PathStep } from './branch-path';
import { gapToCentre, touches, type Placed } from './canvas-live';
import type { Geometry } from './canvas-geometry';
import type { CanvasView, Viewport } from './canvas-view';
import type { Context } from './flow-context';

export const SNAP_CONCURRENCY = 2;
const OFF_SCREEN_PENALTY = 1e9;
const NO_MARGIN = 0;

export enum StateWay {
  Force = 'force',
  Visit = 'visit',
  Data = 'data'
}

export type SnapJob = Placed & { target: string; device: Viewport; context?: Context; sources?: string[]; paths?: string[]; branches?: boolean; state?: { way: StateWay; kind: string } };

export type SnapAnchor = { src: string; tag: string; x: number; y: number; w: number; h: number; href?: string; text?: string };

export type BranchSnap = { id: string; parent: string | null; label: string; kind: string; src: string | null; step: PathStep | null; x: number; y: number; w: number; h: number; url: string; height: number; capped: boolean };

export type Snap = { url: string; height: number; capped: boolean; anchors?: SnapAnchor[]; branches?: BranchSnap[]; hits?: number; geometry?: Geometry };

export type StoredSnap = Snap & { target: string; device?: Viewport };

export const snapFor = <T extends { target: string }>(snaps: Record<string, T>, key: string, target: string | null): T | undefined => (snaps[key]?.target === target ? snaps[key] : undefined);

type Props = {
  max: number;
  capture: (job: SnapJob) => Promise<Snap | null>;
  changed: () => void;
  store?: Map<string, StoredSnap>;
};

export function snapQueue({ max, capture, changed, store = new Map() }: Props) {
  const snaps = store;
  const failed = new Set<string>();
  const outdated = new Set<string>();
  const running = new Map<string, number>();
  const generation = new Map<string, number>();
  let held = false;
  let urgent = new Set<string>();
  let jobs: SnapJob[] = [];
  let view: CanvasView = { scale: 1, x: 0, y: 0 };
  let viewport: Viewport = { w: 0, h: 0 };

  const generationOf = (key: string) => generation.get(key) ?? 0;
  const sameDevice = (a: Viewport | undefined, b: Viewport) => a !== undefined && a.w === b.w && a.h === b.h;
  const fresh = (job: SnapJob) => snaps.get(job.key)?.target === job.target && sameDevice(snaps.get(job.key)?.device, job.device) && !outdated.has(job.key);
  const waiting = (job: SnapJob) => !fresh(job) && !failed.has(job.key) && !running.has(job.key);
  const rank = (job: SnapJob) => gapToCentre(job, view, viewport) + (touches(job, view, viewport, NO_MARGIN) ? 0 : OFF_SCREEN_PENALTY);

  function pump() {
    while (!held) {
      const queued = jobs.filter(waiting);
      const next = queued.find((job) => urgent.has(job.key)) ?? (running.size < max ? queued.sort((a, b) => rank(a) - rank(b))[0] : undefined);
      if (!next) {
        return;
      }
      start(next);
    }
  }

  function start(job: SnapJob) {
    const born = generationOf(job.key);
    running.set(job.key, born);
    void capture(job)
      .catch(() => null)
      .then((snap) => settle(job, born, snap));
  }

  function settle(job: SnapJob, born: number, snap: Snap | null) {
    running.delete(job.key);
    if (born !== generationOf(job.key)) {
      pump();
      return;
    }
    outdated.delete(job.key);
    if (snap) {
<<<<<<< HEAD
      snaps.set(job.key, { ...snap, target: job.target, device: job.device });
=======
      snaps.set(job.key, { ...snap, branches: snap.branches ?? snaps.get(job.key)?.branches, target: job.target });
>>>>>>> b9068a2a9 (Speed up page view and add element overlays)
    } else {
      failed.add(job.key);
    }
    changed();
    pump();
  }

  function want(next: SnapJob[], nextView: CanvasView, nextViewport: Viewport, first: string[] = []) {
    jobs = next;
    urgent = new Set(first);
    view = nextView;
    viewport = nextViewport;
    pump();
  }

  function invalidate(keys: string[]) {
    for (const key of keys) {
      generation.set(key, generationOf(key) + 1);
      outdated.add(key);
      failed.delete(key);
    }
    pump();
  }

  function adopt(job: SnapJob, snap: Snap) {
    if (outdated.has(job.key)) {
      return;
    }
    const awaitsBranches = job.branches && !snap.branches && !snaps.get(job.key)?.branches;
    awaitsBranches || generation.set(job.key, generationOf(job.key) + 1);
    failed.delete(job.key);
    snaps.set(job.key, { ...snap, branches: snap.branches ?? snaps.get(job.key)?.branches, target: job.target, device: job.device });
    changed();
  }

  const stale = () => jobs.filter((job) => snaps.get(job.key)?.target === job.target && !fresh(job)).map((job) => job.key);

  function hold(on: boolean) {
    held = on;
    pump();
  }

  return { snaps, failed, want, invalidate, adopt, hold, stale };
}
