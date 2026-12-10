import { describe, expect, it } from 'vitest';
import { deviceDimsOf } from './device-dims';

const GB = 1024 ** 3;

describe('deviceDimsOf', () => {
  it('reports the node major, coarse cpu and ram buckets and the host version', () => {
    expect(deviceDimsOf({ nodeVersion: '22.4.1', cpus: 8, totalMemory: 16 * GB }, '1.92.0')).toEqual({ node_major: 22, cpu_bucket: '5-8', ram_bucket: '<=16', host_version: '1.92.0' });
  });

  it('omits the host version outside an editor', () => {
    expect(deviceDimsOf({ nodeVersion: '20.0.0', cpus: 2, totalMemory: 4 * GB }, null)).toEqual({ node_major: 20, cpu_bucket: '1-2', ram_bucket: '<=4' });
  });

  it.each([
    [1, '1-2'],
    [4, '3-4'],
    [12, '9-16'],
    [64, '17+']
  ])('puts %i cpus in %s', (cpus, bucket) => {
    expect(deviceDimsOf({ nodeVersion: '22.0.0', cpus, totalMemory: GB }, null).cpu_bucket).toBe(bucket);
  });

  it.each([
    [3.9 * GB, '<=4'],
    [7.8 * GB, '<=8'],
    [31.9 * GB, '<=32'],
    [64 * GB, '32+']
  ])('puts %d bytes in %s', (totalMemory, bucket) => {
    expect(deviceDimsOf({ nodeVersion: '22.0.0', cpus: 4, totalMemory }, null).ram_bucket).toBe(bucket);
  });

  it('drops a host version the server would reject', () => {
    expect(deviceDimsOf({ nodeVersion: '22.0.0', cpus: 4, totalMemory: GB }, '1.92.0-insider')).not.toHaveProperty('host_version');
  });
});
