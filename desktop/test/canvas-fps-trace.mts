type TraceEvent = { ph: string; name: string; cat: string; pid: number; tid: number; ts: number; dur?: number; id?: string; id2?: { local?: string }; args?: Record<string, any> };

export type Summary = {
  frames: number;
  p50: number;
  p95: number;
  p99: number;
  worst: number;
  dropped: number;
  over8: number;
  over16: number;
  over33: number;
  work: { p50: number; p95: number; worst: number };
  long8: number;
  long16: number;
  longest: { ms: number; what: string };
  phases: Record<string, number>;
  rasterMs: number;
  gpuMs: number;
  otherRendererMs: number;
};

export const TRACE_CATEGORIES = ['-*', 'devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'blink.user_timing', 'benchmark', 'viz', 'gpu', 'toplevel'].join(',');

const PHASES = ['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'UpdateLayer', 'HitTest', 'IntersectionObserverController::computeIntersections', 'ParseHTML', 'EvaluateScript', 'FunctionCall', 'FireAnimationFrame', 'EventDispatch', 'TimerFire', 'MajorGC', 'MinorGC', 'V8.GC_MC_BACKGROUND_MARKING'];

const quantile = (xs: number[], q: number) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] : 0);

export function summarise(events: TraceEvent[], mark: string, windowUs: [number, number]): Summary {
  const [from, to] = windowUs;
  const inside = events.filter((e) => e.ts >= from && e.ts <= to);
  const pid = events.find((e) => e.name === mark)?.pid;
  const mainTid = (p: number) => events.find((e) => e.ph === 'M' && e.name === 'thread_name' && e.pid === p && e.args?.name === 'CrRendererMain')?.tid;
  const tid = pid === undefined ? undefined : mainTid(pid);
  const mine = inside.filter((e) => e.pid === pid && e.tid === tid && e.ph === 'X');

  const tasks = mine.filter((e) => (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') && (e.dur ?? 0) > 0);
  const long8 = tasks.filter((e) => e.dur! > 8000);
  const long16 = tasks.filter((e) => e.dur! > 16000);
  const heavy = [...tasks].sort((a, b) => b.dur! - a.dur!)[0];
  const insideOf = (task: TraceEvent) => mine.filter((e) => e !== task && e.ts >= task.ts && e.ts + (e.dur ?? 0) <= task.ts + task.dur! && !['RunTask', 'ThreadControllerImpl::RunTask'].includes(e.name));
  const whatOf = (task: TraceEvent) => {
    const kids = insideOf(task).sort((a, b) => (b.dur ?? 0) - (a.dur ?? 0)).slice(0, 3);

    return kids.map((k) => `${k.name}${k.args?.data?.functionName ? `:${k.args.data.functionName}` : ''}${k.args?.data?.url ? `@${String(k.args.data.url).split('/').pop()}:${k.args.data.lineNumber ?? ''}` : ''} ${((k.dur ?? 0) / 1000).toFixed(1)}ms`).join(' | ');
  };

  const phases: Record<string, number> = {};
  for (const name of PHASES) {
    phases[name] = +(mine.filter((e) => e.name === name).reduce((acc, e) => acc + (e.dur ?? 0), 0) / 1000).toFixed(1);
  }

  const reports = inside.filter((e) => e.name === 'PipelineReporter' && e.pid !== undefined && (e.ph === 'b' || e.ph === 'e') && e.pid === pid);
  const begins = new Map<string, TraceEvent>();
  const frameMs: number[] = [];
  const workMs: number[] = [];
  let dropped = 0;
  for (const e of reports) {
    const key = `${e.id ?? e.id2?.local}`;
    if (e.ph === 'b') {
      begins.set(key, e);
      continue;
    }
    const begin = begins.get(key);
    if (!begin) {
      continue;
    }
    const state = String(e.args?.chrome_frame_reporter?.state ?? begin.args?.chrome_frame_reporter?.state ?? '');
    state.includes('DROPPED') && dropped++;
    frameMs.push((e.ts - begin.ts) / 1000);
  }

  const draws = inside.filter((e) => e.pid === pid && (e.name === 'DrawFrame' || e.name === 'LayerTreeHostImpl::PrepareToDraw') && e.ph !== 'e').map((e) => e.ts).sort((a, b) => a - b);
  const gaps = draws.slice(1).map((t, i) => (t - draws[i]) / 1000);
  void workMs;

  const sumOn = (match: (e: TraceEvent) => boolean) => inside.filter((e) => e.ph === 'X' && match(e)).reduce((acc, e) => acc + (e.dur ?? 0), 0) / 1000;
  const others = events.filter((e) => e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain' && e.pid !== pid).map((e) => `${e.pid}:${e.tid}`);

  return {
    frames: gaps.length,
    p50: +quantile(gaps, 0.5).toFixed(2),
    p95: +quantile(gaps, 0.95).toFixed(2),
    p99: +quantile(gaps, 0.99).toFixed(2),
    worst: +Math.max(0, ...gaps).toFixed(1),
    dropped,
    over8: gaps.filter((g) => g > 8.3 * 1.5).length,
    over16: gaps.filter((g) => g > 16.7 * 1.5).length,
    over33: gaps.filter((g) => g > 33).length,
    work: { p50: +quantile(tasks.map((t) => t.dur! / 1000), 0.5).toFixed(2), p95: +quantile(tasks.map((t) => t.dur! / 1000), 0.95).toFixed(2), worst: +(((heavy?.dur ?? 0) / 1000).toFixed(1)) },
    long8: long8.length,
    long16: long16.length,
    longest: { ms: +((heavy?.dur ?? 0) / 1000).toFixed(1), what: heavy ? whatOf(heavy) : '' },
    phases,
    rasterMs: +sumOn((e) => /RasterTask|RasterBufferImpl|ImageDecodeTask/.test(e.name)).toFixed(1),
    gpuMs: +sumOn((e) => e.name === 'GPUTask' || e.name === 'DrawAndSwap').toFixed(1),
    otherRendererMs: +inside.filter((e) => e.ph === 'X' && e.name === 'RunTask' && others.includes(`${e.pid}:${e.tid}`)).reduce((acc, e) => acc + (e.dur ?? 0), 0) / 1000
  };
}

export const eventsOf = (buffer: Buffer): TraceEvent[] => {
  const parsed = JSON.parse(buffer.toString('utf8'));

  return (Array.isArray(parsed) ? parsed : parsed.traceEvents) as TraceEvent[];
};
