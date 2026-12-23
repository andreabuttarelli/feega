import type { Http } from '../agent37-provider';

export type Seen = { method: string; url: string; headers: Record<string, string>; body: Record<string, unknown> | null };

type Box = { id: string; status: string; name: string | null; metadata: Record<string, string> | null; created: number; resources: { cpu: number; memory: number; disk: number }; network: unknown; idle_timeout_seconds?: number; slept_at?: number };

export type FakeAgent37 = {
  http: Http;
  seen: Seen[];
  boxes: Map<string, Box>;
  events: Map<string, { type: string; at: number }[]>;
  execs: { id: string; command: string; background: boolean }[];
  execExit: { code: number };
  failNext: { status: number; code: string } | null;
  clock: { nowMs: number };
};

const ID_LENGTH = 10;

const reply = (status: number, payload: unknown) => ({ status, json: async () => payload });

const apiError = (status: number, code: string, message = code) => reply(status, { error: { code, message } });

export function fakeAgent37(startMs = 1_800_000_000_000): FakeAgent37 {
  const boxes = new Map<string, Box>();
  const events = new Map<string, { type: string; at: number }[]>();
  const execs: FakeAgent37['execs'] = [];
  const seen: Seen[] = [];
  const clock = { nowMs: startMs };
  const fake = { boxes, events, execs, seen, clock, execExit: { code: 0 }, failNext: null as FakeAgent37['failNext'] };
  let counter = 0;

  const note = (id: string, type: string) => events.set(id, [...(events.get(id) ?? []), { type, at: Math.floor(clock.nowMs / 1000) }]);

  const http: Http = async (url, init) => {
    const body = init.body ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    seen.push({ method: init.method, url, headers: init.headers, body });
    if (fake.failNext) {
      const failure = fake.failNext;
      fake.failNext = null;

      return apiError(failure.status, failure.code);
    }

    const path = new URL(url).pathname.replace(/^\/v1/, '');
    const machine = new URL(url).host === 'sandbox.agent37.app';
    const segments = path.split('/').filter(Boolean);

    if (!machine && init.method === 'GET' && path === '/instances') {
      return reply(200, { data: [...boxes.values()].reverse() });
    }
    if (!machine && init.method === 'POST' && path === '/instances') {
      if (body?.template === 'gone-template') {
        return apiError(404, 'not_found');
      }
      counter += 1;
      const id = `ab12cd34${String(counter).padStart(ID_LENGTH - 8, '0')}`;
      const box: Box = { id, status: 'running', name: (body?.name as string) ?? null, metadata: (body?.metadata as Record<string, string>) ?? null, created: Math.floor(clock.nowMs / 1000), resources: { cpu: 2, memory: 4, disk: (body?.resources as { disk: number }).disk }, network: body?.network };
      boxes.set(id, box);
      note(id, 'instance.started');

      return reply(201, box);
    }

    const box = boxes.get(segments[1]);
    if (!box) {
      return machine ? reply(404, { error: 'not_found' }) : apiError(404, 'not_found');
    }

    if (machine && segments[2] === 'exec') {
      execs.push({ id: box.id, command: body?.command as string, background: body?.background === true });
      note(box.id, 'instance.woke');

      return reply(200, body?.background ? { pid: 4821 } : { exit_code: fake.execExit.code, stdout: 'out\n', stderr: '' });
    }
    if (init.method === 'GET' && segments.length === 2) {
      return reply(200, box);
    }
    if (init.method === 'GET' && segments[2] === 'events') {
      return reply(200, { events: events.get(box.id) ?? [] });
    }
    if (init.method === 'PATCH') {
      Object.assign(box, body);

      return reply(200, box);
    }
    if (init.method === 'POST' && segments[2] === 'stop') {
      box.status = 'stopped';
      note(box.id, 'instance.stopped');

      return reply(200, { id: box.id, status: 'stopped' });
    }
    if (init.method === 'POST' && segments[2] === 'sleep') {
      box.status = 'sleeping';
      box.slept_at = Math.floor(clock.nowMs / 1000);
      note(box.id, 'instance.slept');

      return reply(200, { id: box.id, status: 'sleeping' });
    }
    if (init.method === 'POST' && segments[2] === 'start') {
      box.status = 'running';
      delete box.slept_at;
      note(box.id, 'instance.started');

      return reply(200, { id: box.id, status: 'starting' });
    }
    if (init.method === 'DELETE') {
      boxes.delete(box.id);

      return reply(200, { id: box.id, deleted: true });
    }

    return apiError(400, 'invalid_request');
  };

  const whole = fake as FakeAgent37;
  whole.http = http;

  return whole;
}
