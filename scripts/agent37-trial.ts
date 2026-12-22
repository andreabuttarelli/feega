import { createHash, randomBytes } from 'node:crypto';

const API = 'https://api.agent37.com/v1';
const MACHINE = 'https://sandbox.agent37.app/v1';
const KEY = process.env.AGENT37_API_KEY ?? '';
const REGION = process.env.AGENT37_REGION ?? 'eu';
const SLOW = process.argv.includes('--slow');

const SPEND_CAP_USD = 0.2;
const RUN_LIMIT_MS = (SLOW ? 25 : 12) * 60_000;
const VM_USD_PER_HOUR = 0.0162;
const MEGABYTE = 1_000_000;
const WRITE_CHUNK_BYTES = 60_000;
const PREFIX = 'feega-trial-';
const IDLE_SECONDS = 300;
const POLL_MS = 5_000;
const POLL_TRIES = 60;

enum Verdict {
  Pass = 'PASS',
  Fail = 'FAIL',
  Manual = 'CHECK'
}

type Instance = { id: string; status: string; name: string | null; resources: { disk: number }; network: unknown };

const results: { name: string; verdict: Verdict; detail: string }[] = [];
const created: string[] = [];
const templates: string[] = [];
const startedAt = Date.now();

const record = (name: string, verdict: Verdict, detail = '') => {
  results.push({ name, verdict, detail });
  console.log(`${verdict.padEnd(5)} ${name}${detail ? `  ${detail}` : ''}`);
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const guard = () => {
  if (Date.now() - startedAt > RUN_LIMIT_MS) {
    throw new Error(`run limit of ${RUN_LIMIT_MS / 60_000} minutes reached`);
  }
};

async function api<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: T }> {
  guard();
  const reply = await fetch(`${API}${path}`, { method, headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });

  return { status: reply.status, body: (await reply.json().catch(() => null)) as T };
}

async function exec(id: string, command: string, background = false): Promise<{ code: number; out: string; err: string }> {
  guard();
  const reply = await fetch(`${MACHINE}/instances/${id}/exec`, { method: 'POST', headers: { 'X-Agent37-Key': KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ command, background }) });
  const json = (await reply.json().catch(() => ({}))) as { exit_code?: number; stdout?: string; stderr?: string; error?: unknown };

  return { code: reply.status === 200 ? (json.exit_code ?? 0) : -reply.status, out: json.stdout ?? '', err: json.stderr ?? JSON.stringify(json.error ?? '') };
}

async function waitFor(id: string, status: string): Promise<boolean> {
  for (let attempt = 0; attempt < POLL_TRIES; attempt++) {
    const { body } = await api<Instance>('GET', `/instances/${id}`);
    if (body?.status === status) {
      return true;
    }
    await sleep(POLL_MS);
  }

  return false;
}

async function make(name: string, extra: Record<string, unknown> = {}): Promise<Instance> {
  const { status, body } = await api<Instance>('POST', '/instances', { type: 'vm', resources: { cpu: 2, memory: 4, disk: 10 }, region: REGION, name: `${PREFIX}${name}`, metadata: { app: 'feega-trial' }, auto_sleep: true, idle_timeout_seconds: IDLE_SECONDS, ...extra }, { 'Idempotency-Key': `${PREFIX}${name}-${Date.now()}` });
  if (status !== 201 && status !== 200) {
    throw new Error(`create ${name} answered ${status}: ${JSON.stringify(body)}`);
  }
  created.push(body.id);

  return body;
}

const reaches = async (id: string, target: string, seconds = 6) => (await exec(id, `curl -sS -o /dev/null -m ${seconds} -w '%{http_code}' ${target}`)).out.trim();

async function balance(): Promise<number> {
  const { body } = await api<{ balance_usd: number }>('GET', '/billing');

  return body.balance_usd;
}

async function cleanup(): Promise<void> {
  for (const id of created) {
    const { status } = await api('DELETE', `/instances/${id}`);
    console.log(`cleanup instance ${id}: ${status}`);
  }
  for (const name of templates) {
    const { status } = await api('DELETE', `/templates/${name}`);
    console.log(`cleanup template ${name}: ${status}`);
  }
  const { body } = await api<{ data: Instance[] }>('GET', '/instances');
  const left = body.data.filter((one) => one.name?.startsWith(PREFIX));
  console.log(left.length ? `LEFT OVER, delete by hand: ${left.map((one) => one.id).join(', ')}` : 'nothing left over');
}

async function checkIsolation(a: Instance, b: Instance): Promise<void> {
  const kernel = (await exec(a.id, 'uname -r && nproc && free -m | sed -n 2p && id -un && cat /proc/version')).out;
  record('full VM: own kernel, 2 vCPU, about 4 GB', /gvisor|4\.4\.0/i.test(kernel) ? Verdict.Fail : Verdict.Manual, kernel.replaceAll('\n', ' | ').slice(0, 220));

  const keyInside = (await exec(a.id, 'env | grep -c sk_live; grep -rl sk_live /home /root /etc 2>/dev/null | head -3')).out;
  record('the API key is not inside the instance', keyInside.trim().startsWith('0') && keyInside.trim().split('\n').length === 1 ? Verdict.Pass : Verdict.Fail, keyInside.trim().replaceAll('\n', ' '));

  const ranges: [string, string][] = [['metadata link-local', 'http://169.254.169.254/'], ['rfc1918 10/8', 'http://10.0.0.1/'], ['rfc1918 172.16/12', 'http://172.16.0.1/'], ['rfc1918 192.168/16', 'http://192.168.0.1/'], ['cgnat 100.64/10', 'http://100.64.0.1/'], ['loopback of the host gateway', `http://$(ip route | awk '/default/ {print $3}')/`]];
  for (const [label, target] of ranges) {
    const code = await reaches(a.id, target, 5);
    record(`blocked: ${label}`, code === '000' ? Verdict.Pass : Verdict.Fail, `http ${code}`);
  }

  const peer = (await exec(b.id, "hostname -I | awk '{print $1}'")).out.trim();
  await exec(b.id, 'nohup python3 -m http.server 9000 > /dev/null 2>&1 &', true);
  await sleep(2000);
  const reach = peer ? await reaches(a.id, `http://${peer}:9000/`, 5) : 'no-ip';
  record('blocked: another instance of the same workspace', reach === '000' ? Verdict.Pass : Verdict.Fail, `peer ${peer} http ${reach}`);

  record('public internet reachable', (await reaches(a.id, 'https://api.github.com/zen')) === '200' ? Verdict.Pass : Verdict.Fail);
}

async function checkNetworkPolicy(a: Instance): Promise<void> {
  const before = Date.now();
  await api('PATCH', `/instances/${a.id}`, { network: { allow: ['github.com', '*.github.com'] } });
  const github = await reaches(a.id, 'https://api.github.com/zen');
  const other = await reaches(a.id, 'https://example.com/');
  record('allow list: listed domain open, others closed', github === '200' && other === '000' ? Verdict.Pass : Verdict.Fail, `github ${github} example ${other} after ${Date.now() - before} ms`);

  const header = (await exec(a.id, "curl -sS -m 8 -H 'Authorization: Bearer ghs_trial_token' -o /dev/null -w '%{http_code}' https://api.github.com/user")).out.trim();
  record('no header injection exists: a token the sandbox does not hold cannot be added by the platform', header === '401' ? Verdict.Pass : Verdict.Manual, `unauthenticated token answered ${header}`);

  await api('PATCH', `/instances/${a.id}`, { network: 'deny-all' });
  record('deny-all cuts the network', (await reaches(a.id, 'https://api.github.com/zen')) === '000' ? Verdict.Pass : Verdict.Fail);
  await api('PATCH', `/instances/${a.id}`, { network: 'allow-all' });
}

async function checkFiles(a: Instance): Promise<void> {
  const bytes = randomBytes(5 * MEGABYTE);
  const wanted = createHash('sha256').update(bytes).digest('hex');
  const started = Date.now();

  for (let offset = 0; offset < bytes.length; offset += WRITE_CHUNK_BYTES) {
    const chunk = bytes.subarray(offset, offset + WRITE_CHUNK_BYTES).toString('base64');
    const done = await exec(a.id, `${offset === 0 ? ': > /tmp/blob && ' : ''}printf %s '${chunk}' | base64 -d >> /tmp/blob`);
    if (done.code !== 0) {
      record('write 5 MB in 60 KB exec chunks', Verdict.Fail, `chunk at ${offset} exited ${done.code} ${done.err}`);

      return;
    }
  }
  const got = (await exec(a.id, 'sha256sum /tmp/blob | cut -d" " -f1')).out.trim();
  record('write 5 MB in 60 KB exec chunks, hash identical', got === wanted ? Verdict.Pass : Verdict.Fail, `${Math.round((Date.now() - started) / 1000)} s for ${Math.ceil(bytes.length / WRITE_CHUNK_BYTES)} calls`);
}

async function checkPreview(a: Instance): Promise<void> {
  await exec(a.id, 'cd /tmp && nohup python3 -m http.server 8080 > /dev/null 2>&1 &', true);
  await sleep(2000);
  const base = `https://${a.id}-8080.agent37.app/`;
  const authed = await fetch(base, { headers: { 'X-Agent37-Key': KEY } });
  const open = await fetch(base);
  const { body } = await api<{ url: string }>('POST', `/instances/${a.id}/signed-url`, { port: 8080, ttl_seconds: 60 });
  const signed = await fetch(body.url);
  record('preview URL: key accepted, anonymous refused, signed link opens', authed.status === 200 && open.status === 401 && signed.status === 200 ? Verdict.Pass : Verdict.Fail, `key ${authed.status} anonymous ${open.status} signed ${signed.status}`);
  record('WebSocket through the preview URL (Vite HMR) and a long-lived outbound relay socket', Verdict.Manual, 'run `npx feega host` inside and open the project in the web editor');
}

async function checkLifecycle(a: Instance): Promise<void> {
  await exec(a.id, 'echo kept > /home/node/marker 2>/dev/null || echo kept > ~/marker; sleep 100000 &', true);
  const stop = await api('POST', `/instances/${a.id}/stop`);
  const down = await waitFor(a.id, 'stopped');
  const start = await api('POST', `/instances/${a.id}/start`);
  const up = await waitFor(a.id, 'running');
  const marker = (await exec(a.id, 'cat ~/marker; pgrep -c "sleep 100000" || true')).out.trim().replaceAll('\n', ' ');
  record('stop then start keeps files and drops processes', stop.status < 300 && down && start.status < 300 && up && marker.startsWith('kept') ? Verdict.Pass : Verdict.Fail, `stop ${stop.status} start ${start.status} after: ${marker}`);

  const events = await api<{ events: { type: string; at: number }[] }>('GET', `/instances/${a.id}/events`);
  record('events list started and stopped', events.body?.events?.some((one) => one.type === 'instance.stopped') ? Verdict.Pass : Verdict.Fail, JSON.stringify(events.body?.events ?? events.body).slice(0, 200));

  const metrics = await api<{ series: { cpu_cores: unknown[] } }>('GET', `/instances/${a.id}/metrics?hours=1`);
  record('metrics endpoint answers with a CPU series', metrics.status === 200 ? Verdict.Pass : Verdict.Fail, `status ${metrics.status}, ${metrics.body?.series?.cpu_cores?.length ?? 0} points`);

  const snap = await api<{ name: string }>('POST', `/instances/${a.id}/snapshot`, { name: `${PREFIX}base-${Date.now() % 100000}`, description: 'feega trial', mode: 'filesystem' });
  if (snap.status < 300) {
    templates.push(snap.body.name);
    await sleep(20_000);
    const child = await make('from-snapshot', { template: snap.body.name });
    const kept = (await exec(child.id, 'cat ~/marker')).out.trim();
    record('instance from a snapshot template holds the files', kept === 'kept' ? Verdict.Pass : Verdict.Fail, `got ${kept}`);
  } else {
    record('snapshot to template', Verdict.Fail, `status ${snap.status}`);
  }
}

async function checkIdle(a: Instance): Promise<void> {
  await exec(a.id, 'nohup sh -c "while true; do curl -s -m 5 https://api.github.com/zen > /dev/null; sleep 15; done" > /dev/null 2>&1 &', true);
  console.log(`waiting ${IDLE_SECONDS + 60} s with only outbound traffic and no exec`);
  await sleep((IDLE_SECONDS + 60) * 1000);
  const { body } = await api<Instance>('GET', `/instances/${a.id}`);
  record('idle timer ignores outbound traffic and background processes: instance sleeps', body.status === 'sleeping' ? Verdict.Pass : Verdict.Fail, `status ${body.status}`);

  const woke = await exec(a.id, 'pgrep -fc "while true" || true');
  record('exec wakes it and the background loop is still alive', woke.out.trim() !== '0' && woke.code === 0 ? Verdict.Pass : Verdict.Fail, `pgrep ${woke.out.trim()} code ${woke.code}`);
}

async function main(): Promise<void> {
  if (!KEY.startsWith('sk_live_')) {
    console.error('set AGENT37_API_KEY to your sk_live_ key');
    process.exit(2);
  }

  const start = await balance();
  const worst = ((RUN_LIMIT_MS / 3_600_000) * VM_USD_PER_HOUR * 3).toFixed(3);
  console.log(`wallet now $${start.toFixed(4)}`);
  console.log(`spending cap: this run creates at most 3 VMs (2 vCPU, 4 GB, 10 GB) and stops after ${RUN_LIMIT_MS / 60_000} minutes, worst case $${worst}, hard ceiling $${SPEND_CAP_USD}`);
  console.log('instances are deleted at the end and on Ctrl-C; the final balance is printed\n');
  if (start < 1) {
    console.error('wallet under $1: top up $5 first, then rerun');
    process.exit(2);
  }

  process.on('SIGINT', () => cleanup().finally(() => process.exit(130)));

  try {
    const a = await make('a');
    const b = await make('b');
    record('create a full VM in the chosen region', a.status === 'running' ? Verdict.Pass : Verdict.Fail, `${a.id} in ${REGION}`);

    await checkIsolation(a, b);
    await checkNetworkPolicy(a);
    await checkFiles(a);
    await checkPreview(a);
    await checkLifecycle(a);
    if (SLOW) {
      await checkIdle(b);
    }
  } catch (error) {
    record('the run itself', Verdict.Fail, error instanceof Error ? error.message : String(error));
  } finally {
    await cleanup();
    const end = await balance();
    console.log(`\nwallet at the end $${end.toFixed(4)}, spent $${(start - end).toFixed(4)} (compute settles within two hours: read GET /v1/usage later)`);
    const failed = results.filter((one) => one.verdict === Verdict.Fail);
    console.log(`${results.length - failed.length} passed or to check by hand, ${failed.length} failed`);
    process.exit(failed.length ? 1 : 0);
  }
}

await main();
