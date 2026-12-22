type TraceEvent = { ph: string; name: string; pid: number; tid: number; ts: number; dur?: number; tdur?: number; id2?: { local?: string }; id?: string; args?: Record<string, any> };

export const TRACE_CATEGORIES = ['-*', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing', 'toplevel', 'cc', 'benchmark', 'viz'];
export const FRAME_BUDGET_MS = 8.3;
export const MAIN_BUDGET_MS = 4;

const TASKS = new Set(['ThreadControllerImpl::RunTask', 'ThreadPool_RunTask', 'RunTask']);
const PAGE_WORK = new Set(['FireAnimationFrame', 'TimerFire', 'EventDispatch', 'UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'IntersectionObserverController::computeIntersections', 'FunctionCall', 'EvaluateScript']);
const WORST = 3;

type Cpu = { main: number; pages: number; compositor: number; raster: number; gpu: number; total: number; worstMain: number };
export type Summary = { frames: { delivered: number; missed: number; worst: number[] }; cpu: Cpu; pageWork: Record<string, number> };

export const eventsOf = (buffer: Buffer): TraceEvent[] => {
  const parsed = JSON.parse(buffer.toString('utf8'));

  return Array.isArray(parsed) ? parsed : parsed.traceEvents;
};

const ms = (us: number) => +(us / 1000).toFixed(2);
const sum = (list: TraceEvent[]) => list.reduce((total, e) => total + (e.tdur ?? 0), 0);

function namesOf(events: TraceEvent[]) {
  const threads = new Map<string, string>();
  const processes = new Map<number, string>();
  for (const e of events) {
    e.name === 'thread_name' && threads.set(`${e.pid}:${e.tid}`, e.args?.name);
    e.name === 'process_name' && processes.set(e.pid, e.args?.name);
  }

  return { thread: (e: TraceEvent) => threads.get(`${e.pid}:${e.tid}`) ?? '', process: (e: TraceEvent) => processes.get(e.pid) ?? '' };
}

function pipelineOf(events: TraceEvent[], pid: number) {
  const reports = events.filter((e) => e.name === 'PipelineReporter' && e.pid === pid && e.args?.chrome_frame_reporter?.layer_tree_host_id !== undefined);
  const states = reports.map((e) => ({ ts: e.ts, state: String(e.args!.chrome_frame_reporter.state) }));
  const shown = events.filter((e) => e.name === 'DrawFrame' && e.pid === pid).map((e) => e.ts).sort((a, b) => a - b);
  const gaps = shown.slice(1).map((ts, i) => (ts - shown[i]) / 1000);

  return { delivered: shown.length, missed: states.filter((one) => one.state === 'STATE_DROPPED').length, worst: gaps.sort((a, b) => b - a).slice(0, WORST).map((gap) => +gap.toFixed(1)) };
}

export function summarise(events: TraceEvent[]): Summary {
  const names = namesOf(events);
  const start = events.find((e) => e.name === 'gesture-start')!;
  const end = events.find((e) => e.name === 'gesture-end')!;
  const during = events.filter((e) => e.ts >= start.ts && e.ts <= end.ts);
  const tasks = during.filter((e) => e.ph === 'X' && TASKS.has(e.name));
  const steps = Math.max(1, during.filter((e) => e.name === 'FireAnimationFrame' && e.pid === start.pid).length && pipelineOf(during, start.pid).delivered);

  const editor = events.find((e) => e.name === 'PrePaint' && e.pid === start.pid && e.args?.data?.isOutermostMainFrame)?.args?.data?.frame;
  const frameOf = (e: TraceEvent) => e.args?.beginData?.frame ?? e.args?.data?.frame ?? e.args?.frame;
  const foreign = (e: TraceEvent) => frameOf(e) !== undefined && frameOf(e) !== editor;

  const mainTasks = tasks.filter((e) => names.thread(e) === 'CrRendererMain' && e.pid === start.pid);
  const framesTasks = tasks.filter((e) => names.thread(e) === 'CrRendererMain' && e.pid !== start.pid);
  const nested = during.filter((e) => e.ph === 'X' && e.pid === start.pid && PAGE_WORK.has(e.name) && foreign(e) && e.name !== 'FunctionCall' && e.name !== 'EvaluateScript');
  const per = (list: TraceEvent[]) => ms(sum(list) / steps);

  const main = per(mainTasks);
  const compositor = per(tasks.filter((e) => names.thread(e) === 'Compositor' && e.pid === start.pid));
  const raster = per(tasks.filter((e) => /CompositorTileWorker|ThreadPoolForeground/.test(names.thread(e)) && e.pid === start.pid));
  const gpu = per(tasks.filter((e) => names.process(e) === 'GPU Process'));
  const pageWork = Object.fromEntries([...PAGE_WORK].map((name) => [name, per(during.filter((e) => e.ph === 'X' && e.name === name && foreign(e)))]).filter(([, cost]) => Number(cost) > 0));

  return {
    frames: pipelineOf(during, start.pid),
    cpu: { main, pages: +(per(nested) + per(framesTasks)).toFixed(2), compositor, raster, gpu, total: +(main + compositor + raster + gpu).toFixed(2), worstMain: ms(Math.max(0, ...mainTasks.map((e) => e.tdur ?? 0))) },
    pageWork
  };
}
