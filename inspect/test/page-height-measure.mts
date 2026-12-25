process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { execFileSync } from 'node:child_process';
import { openPanel } from './harness.mts';

const APP = process.env.INSPECT_APP_ROOT!;
const SETTLE_MS = 8000;
const READY_MS = 20_000;
const CHOICES = ['full', 'classic', 'device'];
const BYTES_IN_MB = 1024 * 1024;
const UNITS: Record<string, number> = { B: 1, KB: 1024, MB: BYTES_IN_MB, GB: 1024 * BYTES_IN_MB };

const panel = await openPanel(APP);
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(READY_MS);

const ps = () => execFileSync('ps', ['-axo', 'pid=,ppid=,command=']).toString().split('\n').filter(Boolean).map((line) => {
  const [pid, ppid, ...command] = line.trim().split(/\s+/);

  return { pid: Number(pid), ppid: Number(ppid), command: command.join(' ') };
});

function descendants(root: number) {
  const all = ps();
  const found = new Set<number>([root]);
  for (let grew = true; grew; ) {
    const before = found.size;
    all.filter((p) => found.has(p.ppid)).forEach((p) => found.add(p.pid));
    grew = found.size > before;
  }

  return all.filter((p) => found.has(p.pid) && p.pid !== root);
}

function footprintMb(pid: number): number {
  try {
    const out = execFileSync('footprint', ['-p', String(pid), '--noCategories'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    const match = out.match(/Footprint:\s+([\d.]+)\s+(B|KB|MB|GB)/);

    return match ? (Number(match[1]) * UNITS[match[2]]) / BYTES_IN_MB : 0;
  } catch {
    return 0;
  }
}

const kind = (command: string) => (command.includes('--type=renderer') ? 'renderer' : command.includes('--type=gpu-process') ? 'gpu' : command.includes('--type=') ? 'other' : 'browser');

async function measure(choice: string) {
  await page.locator('[data-testid=more-toggle]').click();
  await page.locator(`[data-testid=page-height-${choice}]`).click();
  await page.waitForTimeout(SETTLE_MS);
  const rows = descendants(process.pid).filter((p) => /chrome|headless_shell|Electron|Feega/i.test(p.command)).map((p) => ({ pid: p.pid, kind: kind(p.command), mb: Math.round(footprintMb(p.pid)) }));
  const total = rows.reduce((sum, row) => sum + row.mb, 0);
  console.log(`\n${choice}: total ${total} MB`);
  console.table(rows.filter((row) => row.mb > 0).sort((a, b) => b.mb - a.mb).slice(0, 8));
}

for (const choice of CHOICES) {
  await measure(choice);
}

await panel.close();
process.exit(0);
