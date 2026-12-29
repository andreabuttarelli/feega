import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ToolRefusal } from '$lib/server/mcp/ports';
import { machineRead, machineReader } from '$lib/server/proactive/live';

const BAD_REQUEST = 400;
const FORBIDDEN = 403;

export const POST: RequestHandler = async ({ request }) => {
  const reader = await machineReader(request);
  if (!reader) {
    return json({ error: 'not_allowed' }, { status: FORBIDDEN });
  }
  const { tool, arguments: args = {} } = (await request.json().catch(() => ({}))) as { tool?: string; arguments?: Record<string, unknown> };
  if (!tool) {
    return json({ error: 'missing_tool' }, { status: BAD_REQUEST });
  }

  try {
    return json({ data: await machineRead(reader, tool, args) });
  } catch (error) {
    return error instanceof ToolRefusal ? json({ error: error.message }, { status: BAD_REQUEST }) : Promise.reject(error);
  }
};
