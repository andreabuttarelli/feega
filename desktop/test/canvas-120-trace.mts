export type TraceEvent = { ph: string; name: string; pid: number; tid: number; ts: number; dur?: number; tdur?: number; args?: Record<string, any> };

export const TRACE_CATEGORIES = ['-*', 'devtools.timeline', 'blink.user_timing', 'toplevel', 'viz', 'gpu'];
export const FRAME_BUDGET_MS = 8.3;
export const MAIN_BUDGET_MS = 4;
export const START = 'gesture-start';
export const END = 'gesture-end';
export const STEP = 'camera-step';

const TASK = 'ThreadControllerImpl::RunTask';
const POOL_TASK = 'ThreadPool_RunTask';
const VSYNC = 'ExternalBeginFrameSourceMac::OnDisplayLinkCallback';
const SWAP = 'SkiaOutputSurfaceImplOnGpu::SwapBuffers';
const NOTHING_NEW = 'Draw skipped.';
const WORST = 3;
const FREEZE_MS = 50;
const STILL_STEPS = 2;

type Cpu = { main: number; pages: number; compositor: number; raster: number; gpu: number; total: number; longest: number };
export type Summary = { ms: number; frames: { screen: number; shown: number; freezes: number; frozenMs: number; worst: number[] }; cpu: Cpu };
export type Stall = { at: number; thread: string; ms: number; cpuMs: number; what: string };

export const eventsOf = (buffer: Buffer): TraceEvent[] => {
  const parsed = JSON.parse(buffer.toString('utf8'));

  return Array.isArray(parsed) ? parsed : parsed.traceEvents;
};

const round = (value: number) => +value.toFixed(2);
const cpuOf = (list: TraceEvent[]) => list.reduce((total, e) => total + (e.tdur ?? 0), 0) / 1000;

function placesOf(events: TraceEvent[]) {
  const threads = new Map<string, string>();
  const processes = new Map<number, string>();
  for (const e of events) {
    e.name === 'thread_name' && threads.set(`${e.pid}:${e.tid}`, e.args?.name);
    e.name === 'process_name' && processes.set(e.pid, e.args?.name);
  }

  return (e: TraceEvent) => ({ thread: threads.get(`${e.pid}:${e.tid}`) ?? '', process: processes.get(e.pid) ?? '' });
}

function framesOf(during: TraceEvent[]) {
  const swaps = during.filter((e) => e.name === SWAP || e.name === NOTHING_NEW).map((e) => e.ts + (e.dur ?? 0)).sort((a, b) => a - b);
  const steps = during.filter((e) => e.name === STEP).map((e) => e.ts).sort((a, b) => a - b);
  const vsyncs = during.filter((e) => e.name === VSYNC).map((e) => e.ts).sort((a, b) => a - b);
  const before = (list: number[], at: number) => {
    let low = 0;
    for (let high = list.length; low < high; ) {
      const middle = (low + high) >> 1;
      list[middle] <= at ? (low = middle + 1) : (high = middle);
    }

    return low;
  };
  const moved = (list: number[], from: number, to: number) => before(list, to) - before(list, from);
  const gaps = swaps.slice(1).map((ts, i) => ({ ms: (ts - swaps[i]) / 1000, steps: moved(steps, swaps[i], ts) })).filter((gap) => gap.steps >= STILL_STEPS).sort((a, b) => b.ms - a.ms);
  const frozen = gaps.filter((gap) => gap.ms > FREEZE_MS);
  const still = swaps.slice(1).reduce((sum, ts, i) => sum + (moved(steps, swaps[i], ts) === 0 ? moved(vsyncs, swaps[i], ts) - 1 : 0), 0);

  return { screen: vsyncs.length - Math.max(0, still), shown: swaps.length, freezes: frozen.length, frozenMs: Math.round(frozen.reduce((sum, gap) => sum + gap.ms, 0)), worst: gaps.slice(0, WORST).map((gap) => Math.round(gap.ms)) };
}

function gestureOf(events: TraceEvent[]) {
  const start = events.find((e) => e.name === START)!;
  const end = events.find((e) => e.name === END)!;

  return { start, end, during: events.filter((e) => e.ts >= start.ts && e.ts <= end.ts) };
}

export function summarise(events: TraceEvent[], steps: number): Summary {
  const where = placesOf(events);
  const { start, end, during } = gestureOf(events);
  const tasks = during.filter((e) => e.ph === 'X' && (e.name === TASK || e.name === POOL_TASK)).map((e) => ({ e, ...where(e) }));
  const pick = (match: (one: (typeof tasks)[number]) => boolean) => tasks.filter(match).map((one) => one.e);
  const per = (list: TraceEvent[]) => round(cpuOf(list) / Math.max(1, steps));

  const own = pick((one) => one.thread === 'CrRendererMain' && one.e.pid === start.pid);
  const main = per(own);
  const pages = per(pick((one) => one.thread === 'CrRendererMain' && one.e.pid !== start.pid));
  const compositor = per(pick((one) => one.thread === 'Compositor' && one.process === 'Renderer'));
  const raster = per(pick((one) => one.process === 'Renderer' && one.e.name === POOL_TASK));
  const gpu = per(pick((one) => one.process === 'GPU Process'));

  return {
    ms: Math.round((end.ts - start.ts) / 1000),
    frames: framesOf(during),
    cpu: { main, pages, compositor, raster, gpu, total: round(main + pages + compositor + raster + gpu), longest: round(Math.max(0, ...own.map((e) => (e.tdur ?? 0) / 1000))) }
  };
}

const NOISE = new Set([TASK, 'RunTask', 'Receive mojo message', 'SimpleWatcher::OnHandleReady', 'v8.run', 'V8.RunMicrotasks', 'RunMicrotasks', 'BlinkScheduler_PerformMicrotaskCheckpoint']);
const CAUSES = 4;
const SELF_MIN_MS = 1.5;

function labelOf(e: TraceEvent): string {
  const data = e.args?.data ?? {};
  const place = data.url ? ` ${String(data.url).split('/').pop()!.split('?')[0]}:${data.lineNumber}:${data.columnNumber}` : '';

  return `${e.name}${data.functionName ? ` ${data.functionName}` : ''}${place}${data.type ? ` ${data.type}` : ''}`;
}

export function stallsOf(events: TraceEvent[], minMs: number): Stall[] {
  const where = placesOf(events);
  const { start, during } = gestureOf(events);
  const watched = new Set(['CrRendererMain', 'CrGpuMain', 'VizCompositorThread', 'Compositor']);
  const long = during.filter((e) => e.ph === 'X' && e.name === TASK && (e.dur ?? 0) >= minMs * 1000 && watched.has(where(e).thread));

  const candidates = Map.groupBy(during.filter((e) => e.ph === 'X' && (e.dur ?? 0) >= SELF_MIN_MS * 1000 && !NOISE.has(e.name)), (e) => `${e.pid}:${e.tid}`);

  return long.map((task) => {
    const inside = (candidates.get(`${task.pid}:${task.tid}`) ?? []).filter((e) => e.ts >= task.ts && e.ts + e.dur! <= task.ts + task.dur!);
    const self = new Map<string, number>();
    for (const e of inside) {
      const nested = inside.filter((one) => one !== e && one.ts >= e.ts && one.ts + one.dur! <= e.ts + e.dur!);
      const direct = nested.filter((one) => !nested.some((other) => other !== one && other.ts <= one.ts && other.ts + other.dur! >= one.ts + one.dur!));
      self.set(labelOf(e), (self.get(labelOf(e)) ?? 0) + e.dur! - direct.reduce((sum, one) => sum + one.dur!, 0));
    }
    const what = [...self].sort((a, b) => b[1] - a[1]).slice(0, CAUSES).map(([name, us]) => `${name} ${Math.round(us / 1000)}`).join(' | ');
    const { thread } = where(task);
    const owner = thread === 'CrRendererMain' ? (task.pid === start.pid ? 'editor' : 'pages') : thread === 'Compositor' ? (task.pid === start.pid ? 'editor compositor' : 'pages compositor') : thread;

    return { at: (task.ts - start.ts) / 1000, thread: owner, ms: Math.round(task.dur! / 1000), cpuMs: Math.round((task.tdur ?? 0) / 1000), what };
  });
}
