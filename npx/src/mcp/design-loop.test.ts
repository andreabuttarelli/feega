import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { DESIGN_LOOP, DESIGN_LOOP_PROMPT, MAX_ROUNDS } from './design-loop';
import { toolServer } from './server';

const SKILL = readFileSync(join(__dirname, '../../../skills/feega/design-loop.md'), 'utf8');

const STEPS = ['feega_design brief', 'feega_variant create', 'feega_variant write', 'feega_screenshot look', 'feega_check check', 'feega_check score', 'feega_check compare'];

describe('the design loop the MCP teaches', () => {
  it('names each tool in the order of the loop', () => {
    const at = STEPS.map((tool) => DESIGN_LOOP.indexOf(tool));

    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('stops after a fixed number of rounds and leaves the variant to the human', () => {
    expect(DESIGN_LOOP).toContain(`at most ${MAX_ROUNDS} rounds`);
    expect(DESIGN_LOOP).toContain('Never call feega_variant apply');
  });

  it('is offered as a prompt of the server', async () => {
    const server = toolServer('0.0.0', {});
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 't', version: '0' });
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

    const listed = await client.listPrompts();
    const got = await client.getPrompt({ name: DESIGN_LOOP_PROMPT });

    expect(listed.prompts.map((p) => p.name)).toEqual([DESIGN_LOOP_PROMPT]);
    expect(got.messages[0].content).toEqual({ type: 'text', text: DESIGN_LOOP });
  });

  it('scores the page and scores it again to confirm the score rose', () => {
    expect(DESIGN_LOOP).toContain('confirm the score rose');
    expect(SKILL).toContain('confirm the score rose');
  });

  it('is the same loop as the skill file', () => {
    expect(STEPS.every((tool) => SKILL.includes(tool))).toBe(true);
    expect(SKILL).toContain(`at most ${MAX_ROUNDS} rounds`);
    expect(SKILL).toContain('Never call feega_variant apply');
  });
});
