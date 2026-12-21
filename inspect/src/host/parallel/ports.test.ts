import { describe, expect, it } from 'vitest';
import { portAllocator } from './ports';

const always = async () => true;

describe('portAllocator', () => {
  it('gives each key its own port and keeps it', async () => {
    const ports = portAllocator({ first: 5300, count: 3, free: always });

    expect(await ports.take('a')).toBe(5300);
    expect(await ports.take('b')).toBe(5301);
    expect(await ports.take('a')).toBe(5300);
  });

  it('skips ports something else listens on', async () => {
    const ports = portAllocator({ first: 5300, count: 3, free: async (port) => port !== 5300 });

    expect(await ports.take('a')).toBe(5301);
  });

  it('reuses a released port', async () => {
    const ports = portAllocator({ first: 5300, count: 1, free: always });
    await ports.take('a');
    ports.release('a');

    expect(await ports.take('b')).toBe(5300);
  });

  it('gives distinct ports to takes made at the same time', async () => {
    const slow = async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));

      return true;
    };
    const ports = portAllocator({ first: 5300, count: 3, free: slow });

    const taken = await Promise.all([ports.take('a'), ports.take('b')]);

    expect(new Set(taken).size).toBe(2);
  });

  it('refuses when the range is full', async () => {
    const ports = portAllocator({ first: 5300, count: 1, free: always });
    await ports.take('a');

    await expect(ports.take('b')).rejects.toThrow(/no free port/i);
  });
});
