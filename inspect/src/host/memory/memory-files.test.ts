import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { memoryFor } from './memory-files';

const project = (): string => mkdtempSync(join(tmpdir(), 'memory-'));

const write = (root: string, file: string, text: string): void => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};

describe('memoryFor', () => {
  it('is null when the project keeps no memory', async () => {
    expect(await memoryFor(project(), 'designer')).toBeNull();
  });

  it('reads the shared file and the file of the agent from the project', async () => {
    const root = project();
    write(root, '.feega/MEMORY.md', '- ships on Fridays\n');
    write(root, '.feega/agents/designer/MEMORY.md', '- likes 8px\n');

    const block = await memoryFor(root, 'designer');

    expect(block).toContain('- ships on Fridays');
    expect(block).toContain('- likes 8px');
  });

  it('does not show one agent the memory of another', async () => {
    const root = project();
    write(root, '.feega/agents/growth/MEMORY.md', '- growth secret\n');

    expect(await memoryFor(root, 'designer')).toBeNull();
  });

  it('gives a chat without an agent only the shared memory', async () => {
    const root = project();
    write(root, '.feega/MEMORY.md', '- shared\n');
    write(root, '.feega/agents/designer/MEMORY.md', '- mine\n');

    const block = await memoryFor(root, null);

    expect(block).toContain('- shared');
    expect(block).not.toContain('- mine');
  });

  it('refuses a slug that leaves the agents folder', async () => {
    const root = project();
    write(root, 'MEMORY.md', '- outside\n');

    expect(await memoryFor(root, '..')).toBeNull();
  });
});
