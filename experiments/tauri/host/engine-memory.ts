import { readFileSync } from 'node:fs';
import { HealthEvent, healthLine } from '../../../inspect/src/host/health-line';

const GB = 1024 ** 3;
export const SOFT_LIMIT_BYTES = 3 * GB;
export const HARD_LIMIT_BYTES = 6 * GB;

export enum Weight {
  Light = 'light',
  Heavy = 'heavy',
  TooHeavy = 'too-heavy'
}

export function weightOf(bytes: number | null): Weight {
  if (bytes === null || bytes < SOFT_LIMIT_BYTES) {
    return Weight.Light;
  }

  return bytes < HARD_LIMIT_BYTES ? Weight.Heavy : Weight.TooHeavy;
}

const USAGE_V0 = 0;
const USAGE_BYTES = 96;
const FOOTPRINT_AT = 72;
const KB = 1024;
const RESIDENT_AND_SWAPPED = /^Vm(?:RSS|Swap):\s+(\d+) kB/gm;

function macReader(): (pid: number) => number | null {
  const { dlopen, FFIType, ptr } = require('bun:ffi');
  const { symbols } = dlopen('libproc.dylib', { proc_pid_rusage: { args: [FFIType.i32, FFIType.i32, FFIType.ptr], returns: FFIType.i32 } });
  const usage = new BigUint64Array(USAGE_BYTES / BigUint64Array.BYTES_PER_ELEMENT);

  return (pid) => (symbols.proc_pid_rusage(pid, USAGE_V0, ptr(usage)) === 0 ? Number(usage[FOOTPRINT_AT / BigUint64Array.BYTES_PER_ELEMENT]) : null);
}

function linuxReader(pid: number): number | null {
  try {
    return [...readFileSync(`/proc/${pid}/status`, 'utf8').matchAll(RESIDENT_AND_SWAPPED)].reduce((sum, [, kb]) => sum + Number(kb) * KB, 0);
  } catch {
    return null;
  }
}

const unread = () => null;

export function memoryReader(platform: string = process.platform): (pid: number) => number | null {
  if (platform === 'linux') {
    return linuxReader;
  }

  return platform === 'darwin' ? macReader() : unread;
}

const LOOK_MS = 5000;
const TOP = 12;

const most = (counts: Record<string, number>) => Object.fromEntries(Object.entries(counts).sort(([, a], [, b]) => b - a).slice(0, TOP));

export function noteHeavyHeap() {
  const usedBy = memoryReader();
  const look = setInterval(() => {
    const bytes = usedBy(process.pid);
    if (weightOf(bytes) === Weight.Light) {
      return;
    }
    clearInterval(look);
    const { heapStats } = require('bun:jsc');
    const { heapSize, extraMemorySize, objectTypeCounts, protectedObjectTypeCounts } = heapStats();
    console.log(healthLine({ event: HealthEvent.Heavy, data: { bytes, heapSize, extraMemorySize, objects: most(objectTypeCounts), held: most(protectedObjectTypeCounts) } }));
  }, LOOK_MS);
  look.unref();
}
