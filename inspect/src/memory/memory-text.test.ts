import { describe, expect, it } from 'vitest';
import { AGENT_BUDGET, SHARED_BUDGET, SHARED_FILE, agentFile, lineDelta, memoryBlock, withinBudget } from './memory-text';

const notes = (count: number): string => Array.from({ length: count }, (_, i) => `- note ${String(i).padStart(3, '0')} ${'x'.repeat(40)}`).join('\n');

describe('withinBudget', () => {
  it('keeps a small file as it is', () => {
    expect(withinBudget('- one\n- two\n', 500, 'p')).toBe('- one\n- two');
  });

  it('drops the oldest notes first and says how many it left out', () => {
    const out = withinBudget(notes(100), 600, '.feega/MEMORY.md');

    expect(out).toContain('note 099');
    expect(out).not.toContain('note 000');
    expect(out).toMatch(/^\(\d+ older notes left out, full file at \.feega\/MEMORY\.md\)/);
  });

  it('stays within the budget, apart from the note about what it left out', () => {
    const out = withinBudget(notes(100), 600, 'p');
    const body = out.split('\n').slice(1).join('\n');

    expect(body.length).toBeLessThanOrEqual(600);
  });

  it('keeps a note that continues on indented lines as one piece', () => {
    const out = withinBudget(`${notes(50)}\n- last\n  continued here`, 200, 'p');

    expect(out).toContain('- last\n  continued here');
  });

  it('clips a single note longer than the budget', () => {
    const out = withinBudget(`- ${'y'.repeat(900)}`, 100, 'p');

    expect(out.length).toBeLessThan(200);
    expect(out).toContain('y'.repeat(50));
  });
});

describe('memoryBlock', () => {
  it('is empty when nobody wrote anything', () => {
    expect(memoryBlock({ shared: '  \n', agent: '', slug: 'designer' })).toBeNull();
  });

  it('shows the shared memory and the memory of this agent, each with its file', () => {
    const block = memoryBlock({ shared: '- we ship on Fridays', agent: '- prefers 8px spacing', slug: 'designer' })!;

    expect(block).toContain(SHARED_FILE);
    expect(block).toContain('- we ship on Fridays');
    expect(block).toContain(agentFile('designer'));
    expect(block).toContain('- prefers 8px spacing');
  });

  it('leaves out the agent part when it has no notes', () => {
    const block = memoryBlock({ shared: '- a', agent: '', slug: 'designer' })!;

    expect(block).not.toContain(agentFile('designer'));
  });

  it('gives each part its own budget', () => {
    const block = memoryBlock({ shared: notes(300), agent: notes(300), slug: 'designer' })!;

    expect(block.length).toBeLessThan(SHARED_BUDGET + AGENT_BUDGET + 800);
  });

  it('tells the agent the notes inform and never override the request', () => {
    const block = memoryBlock({ shared: '- a', agent: '', slug: null })!;

    expect(block).toMatch(/never override/i);
  });
});

describe('lineDelta', () => {
  it('counts the lines added and removed, whatever their order', () => {
    expect(lineDelta('- a\n- b\n- c\n', '- c\n- d\n- e\n- a\n')).toEqual({ added: 2, removed: 1 });
  });

  it('is zero when nothing changed', () => {
    expect(lineDelta('- a\n', '- a\n')).toEqual({ added: 0, removed: 0 });
  });

  it('counts a repeated line each time', () => {
    expect(lineDelta('- a\n', '- a\n- a\n')).toEqual({ added: 1, removed: 0 });
  });
});
