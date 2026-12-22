type TraceEvent = { ph: string; name: string; cat: string; pid: number; tid: number; ts: number; dur?: number; tdur?: number; args?: Record<string, any> };

export const TRACE_CATEGORIES = ['-*', 'devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'blink.user_timing', 'toplevel', ...(process.env.INVALIDATIONS ? ['disabled-by-default-devtools.timeline.invalidationTracking'] : [])].join(',');

const TASKS = new Set(['ThreadControllerImpl::RunTask', 'ThreadPool_RunTask', 'RunTask']);

export type Counts = {
  restyles: number;
  restyledElements: number;
  layouts: number;
  layoutObjects: number;
  paints: number;
  layerUpdates: number;
  commits: number;
};

export type Cpu = { main: number; compositor: number; raster: number; gpu: number; frames: number; browser: number };

export type Summary = { pages: { restyles: number; restyledElements: number; layouts: number; paints: number; ms: number };
  counts: Counts; cpuMs: Cpu; longestTask: { ms: number; cpuMs: number; what: string }; tasksOver8: number; tasksOver16: number };

export const eventsOf = (buffer: Buffer): TraceEvent[] => {
  const parsed = JSON.parse(buffer.toString('utf8'));

  return (Array.isArray(parsed) ? parsed : parsed.traceEvents) as TraceEvent[];
};

const names = (events: TraceEvent[], kind: 'thread_name' | 'process_name') => {
  const map = new Map<string, string>();
  for (const e of events) {
    e.ph === 'M' && e.name === kind && map.set(kind === 'thread_name' ? `${e.pid}:${e.tid}` : `${e.pid}`, String(e.args?.name));
  }

  return map;
};

export function summarise(events: TraceEvent[], mark: string, from: number, to: number): Summary {
  const threads = names(events, 'thread_name');
  const procs = names(events, 'process_name');
  const pid = events.find((e) => e.name === mark)?.pid;
  const inside = events.filter((e) => e.ph === 'X' && e.ts >= from && e.ts <= to);
  const mine = inside.filter((e) => e.pid === pid && threads.get(`${e.pid}:${e.tid}`) === 'CrRendererMain');
  const frameOf = (e: TraceEvent): string | undefined => e.args?.beginData?.frame ?? e.args?.data?.frame ?? e.args?.frame;
  const editor = events.find((e) => e.name === 'PrePaint' && e.args?.data?.isOutermostMainFrame && e.pid === pid)?.args?.data?.frame;
  const ours = (e: TraceEvent) => frameOf(e) === editor;
  const theirs = (e: TraceEvent) => frameOf(e) !== undefined && frameOf(e) !== editor;
  const count = (name: string) => mine.filter((e) => e.name === name && ours(e));
  const others = (name: string) => mine.filter((e) => e.name === name && theirs(e));
  const PAGE_WORK = ['FireAnimationFrame', 'UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'FunctionCall', 'EvaluateScript', 'TimerFire', 'EventDispatch', 'HitTest'];
  const sum = (list: TraceEvent[], pick: (e: TraceEvent) => number) => list.reduce((acc, e) => acc + pick(e), 0);

  const layouts = count('Layout');
  const restyles = count('UpdateLayoutTree');
  const counts: Counts = {
    restyles: restyles.length,
    restyledElements: sum(restyles, (e) => e.args?.elementCount ?? 0),
    layouts: layouts.length,
    layoutObjects: sum(layouts, (e) => e.args?.beginData?.dirtyObjects ?? 0),
    paints: count('Paint').length,
    layerUpdates: count('UpdateLayer').length + count('Layerize').length,
    commits: count('Commit').length
  };

  const tasks = inside.filter((e) => TASKS.has(e.name));
  const cpu = (match: (thread: string, proc: string, e: TraceEvent) => boolean) => +(sum(tasks.filter((e) => match(threads.get(`${e.pid}:${e.tid}`) ?? '', procs.get(`${e.pid}`) ?? '', e)), (e) => e.tdur ?? 0) / 1000).toFixed(1);
  const cpuMs: Cpu = {
    main: cpu((t, _p, e) => t === 'CrRendererMain' && e.pid === pid),
    compositor: cpu((t, _p, e) => t === 'Compositor' && e.pid === pid),
    raster: cpu((t, _p, e) => /CompositorTileWorker|ThreadPoolForegroundWorker/.test(t) && e.pid === pid),
    gpu: cpu((t, p) => p === 'GPU Process' && /CrGpuMain|VizCompositor/.test(t)),
    frames: cpu((t, _p, e) => t === 'CrRendererMain' && e.pid !== pid),
    browser: cpu((t) => t === 'CrBrowserMain')
  };

  const own = tasks.filter((e) => e.pid === pid && threads.get(`${e.pid}:${e.tid}`) === 'CrRendererMain');
  const heavy = [...own].sort((a, b) => (b.dur ?? 0) - (a.dur ?? 0))[0];
  const kids = heavy ? mine.filter((e) => e.ts >= heavy.ts && e.ts + (e.dur ?? 0) <= heavy.ts + (heavy.dur ?? 0)).sort((a, b) => (b.dur ?? 0) - (a.dur ?? 0)).slice(0, 3) : [];

  const pages = { restyles: others('UpdateLayoutTree').length, restyledElements: sum(others('UpdateLayoutTree'), (e) => e.args?.elementCount ?? 0), layouts: others('Layout').length, paints: others('Paint').length, ms: +(sum(mine.filter((e) => ['FireAnimationFrame', 'TimerFire', 'EvaluateScript', 'EventDispatch'].includes(e.name) && theirs(e)), (e) => e.tdur ?? 0) / 1000).toFixed(1) };
  void PAGE_WORK;

  return {
    pages,
    counts,
    cpuMs,
    longestTask: { ms: +((heavy?.dur ?? 0) / 1000).toFixed(1), cpuMs: +((heavy?.tdur ?? 0) / 1000).toFixed(1), what: kids.map((k) => `${k.name}${k.args?.data?.functionName ? `:${k.args.data.functionName}` : ''} ${((k.dur ?? 0) / 1000).toFixed(1)}`).join(' | ') },
    tasksOver8: own.filter((e) => (e.tdur ?? 0) > 8000).length,
    tasksOver16: own.filter((e) => (e.tdur ?? 0) > 16000).length
  };
}
