import { describe, expect, it } from 'vitest';
import { Wire, metered, type Metered } from './usage-meter';

const chunk = (data: object | string) => `data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`;

const stream = (parts: string[]) => new Response(parts.join(''), { headers: { 'content-type': 'text/event-stream' } });

async function run(reply: Response) {
  const seen: { done: Metered[]; cut: (Metered | null)[] } = { done: [], cut: [] };
  const out = await metered(reply, { done: (s) => void seen.done.push(s), cut: (s) => void seen.cut.push(s) }, Wire.OpenAI);
  await out.text();

  return seen;
}

describe('metering an OpenAI chat completion', () => {
  it('reads usage from the last chunk of a stream, splitting cached input from fresh input', async () => {
    const seen = await run(
      stream([
        chunk({ model: 'openai/gpt-6.2-sol', choices: [{ delta: { content: 'hi' } }] }),
        chunk({ model: 'openai/gpt-6.2-sol', choices: [], usage: { prompt_tokens: 1000, completion_tokens: 40, prompt_tokens_details: { cached_tokens: 600, cache_write_tokens: 0 } } }),
        chunk('[DONE]')
      ])
    );

    expect(seen.done).toEqual([{ model: 'openai/gpt-6.2-sol', usage: { input: 400, output: 40, cacheRead: 600, cacheWrite5m: 0, cacheWrite1h: 0 } }]);
    expect(seen.cut).toHaveLength(0);
  });

  it('settles on an estimate when the stream ends with no usage', async () => {
    const seen = await run(stream([chunk({ model: 'openai/gpt-6.2-sol', choices: [{ delta: { content: 'x'.repeat(300) } }] })]));

    expect(seen.done).toHaveLength(0);
    expect(seen.cut).toHaveLength(1);
  });

  it('reads usage from a plain JSON answer', async () => {
    const seen = await run(Response.json({ model: 'google/gemini-4-neon', usage: { prompt_tokens: 100, completion_tokens: 10 } }));

    expect(seen.done).toEqual([{ model: 'google/gemini-4-neon', usage: { input: 0, output: 10, cacheRead: 0, cacheWrite5m: 100, cacheWrite1h: 0 } }]);
  });

  it('reports what the gateway says the call cost, surcharge included', async () => {
    const usage = { prompt_tokens: 100, completion_tokens: 10, cost: 0.0002938, gateway_cost: 0.0003938 };
    const seen = await run(stream([chunk({ model: 'openai/gpt-6-luna', choices: [], usage }), chunk('[DONE]')]));

    expect(seen.done[0].costUsd).toBe(0.0003938);
  });

  it('counts tool call arguments as output when estimating', async () => {
    const seen = await run(stream([chunk({ model: 'm', choices: [{ delta: { tool_calls: [{ function: { arguments: 'y'.repeat(300) } }] } }] })]));

    expect(seen.cut[0]?.usage.output).toBeGreaterThanOrEqual(100);
  });
});
