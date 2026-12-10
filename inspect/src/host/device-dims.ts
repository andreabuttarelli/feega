import { cpus, totalmem } from 'node:os';

const GIB = 1024 ** 3;
const HOST_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;

export type Machine = { nodeVersion: string; cpus: number; totalMemory: number };

export type DeviceDims = { node_major: number; cpu_bucket: string; ram_bucket: string; host_version?: string };

export const nodeMachine = (): Machine => ({ nodeVersion: process.versions.node, cpus: cpus().length, totalMemory: totalmem() });

const CPU_BUCKETS: [number, string][] = [
  [2, '1-2'],
  [4, '3-4'],
  [8, '5-8'],
  [16, '9-16']
];

const RAM_BUCKETS: [number, string][] = [
  [4, '<=4'],
  [8, '<=8'],
  [16, '<=16'],
  [32, '<=32']
];

const bucketOf = (value: number, buckets: [number, string][], top: string) => buckets.find(([limit]) => value <= limit)?.[1] ?? top;

export const deviceDimsOf = (machine: Machine, hostVersion: string | null): DeviceDims => ({
  node_major: Number(machine.nodeVersion.split('.')[0]),
  cpu_bucket: bucketOf(machine.cpus, CPU_BUCKETS, '17+'),
  ram_bucket: bucketOf(machine.totalMemory / GIB, RAM_BUCKETS, '32+'),
  ...(hostVersion && HOST_VERSION.test(hostVersion) ? { host_version: hostVersion } : {})
});
