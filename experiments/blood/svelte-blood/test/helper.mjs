// Temporary staging for the ui backend: kit/ui + generated src in one Blood workspace.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
export function bloodCheck(out) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-ui-'));
  fs.mkdirSync(path.join(dir, 'app'));
  fs.writeFileSync(path.join(dir, 'workspace.blood'), 'Workspace { members: ["app"] }\n');
  fs.writeFileSync(path.join(dir, 'app/package.blood'), 'Package { name: "app"\n deps: [ Dep { name: "ui", source: .Blood, allow_ffi: true, allow_callbacks: ["blood_ui_live_relayout_cb"] } ] }\n');
  for (const f of fs.readdirSync(path.join(root, 'kit/ui'))) fs.copyFileSync(path.join(root, 'kit/ui', f), path.join(dir, 'app', f));
  for (const f of fs.readdirSync(path.join(out, 'src')).filter((f) => f.endsWith('.blood'))) fs.writeFileSync(path.join(dir, 'app', f), fs.readFileSync(path.join(out, 'src', f), 'utf8').replaceAll('kit.View<', 'ui.View<'));
  const env = { ...process.env, PATH: `/root/.blood/bin:${process.env.PATH}` };
  const run = (...a) => execFileSync('blood', a, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    run('pkg', 'lock');
    run('check');
    fs.rmSync(dir, { recursive: true, force: true });
    return { ok: true, out: '' };
  } catch (e) {
    return { ok: false, out: `${e.stdout}${e.stderr}`, dir };
  }
}
if (process.argv[1] === import.meta.filename) {
  const r = bloodCheck(process.argv[2]);
  console.log(r.ok ? 'ok' : r.out.split('\n').slice(0, +(process.argv[3] ?? 30)).join('\n') + '\n' + r.dir);
  process.exit(r.ok ? 0 : 1);
}
