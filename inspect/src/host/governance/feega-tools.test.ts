import { describe, expect, it } from 'vitest';
import { leanSurface, surface } from '../../../../npx/src/mcp/grouped';
import { localTools } from '../../../../npx/src/mcp/local-tools';
import { skillTools } from '../../../../npx/src/mcp/skill-tools';
import { cloudTools } from '../../../../npx/src/mcp/tools';
import { ActionClass, FEEGA_TOOLS, cardTitleOf, classOf, feegaToolOf } from './action-class';

const local = localTools({ registry: { list: () => [], save: () => undefined, drop: () => undefined }, send: fetch, cwd: '/work', git: async () => '', cloud: '' });

const cloud = cloudTools({ api: {} as never, share: {} as never, editors: {} as never, cwd: '/work' });

const all = { ...local, ...skillTools('/home', []), ...cloud };

const registered = [...new Set([...Object.keys(surface(all).tools), ...Object.keys(leanSurface(all).tools)])].filter((name) => name.startsWith('feega_'));

describe('the class of Feega own tools', () => {
  it('finds the tools the agent is given', () => {
    expect(registered).toContain('feega_point');
  });

  it.each(registered)('%s has a class', (name) => {
    expect(FEEGA_TOOLS[name], `${name} is not in FEEGA_TOOLS`).toBeDefined();
  });

  it('has no row for a tool that is not registered', () => {
    expect(Object.keys(FEEGA_TOOLS).filter((name) => !registered.includes(name))).toEqual([]);
  });

  it('puts the cursor tool in the class that never asks', () => {
    expect(classOf({ kind: 'other', title: 'feega: feega_point' })).toBe(ActionClass.Show);
    expect(classOf({ kind: 'other', title: 'mcp__feega__feega_point' })).toBe(ActionClass.Show);
  });

  it('finds the tool in what each runner calls it', () => {
    expect(feegaToolOf('feega: feega_point')).toBe('feega_point');
    expect(feegaToolOf('Tool: feega/feega_point')).toBe('feega_point');
    expect(feegaToolOf('mcp__sentry__feega_unknown_thing')).toBeUndefined();
    expect(feegaToolOf('Bash')).toBeUndefined();
  });

  it('keeps sending and memory on their own rules', () => {
    expect(classOf({ kind: 'other', title: 'feega: feega_telegram' })).toBe(ActionClass.Send);
    expect(classOf({ kind: 'other', title: 'feega: feega_memory' })).toBe(ActionClass.Memory);
  });

  it('gives every tool a sentence for the card', () => {
    expect(Object.entries(FEEGA_TOOLS).filter(([, row]) => !row.says)).toEqual([]);
  });

  it('says in plain words what the agent wants to do', () => {
    expect(cardTitleOf('feega: feega_point', 'Designer')).toBe('Designer wants to point at an element on the page');
    expect(cardTitleOf('Bash', 'Designer')).toBe('Bash');
  });
});
