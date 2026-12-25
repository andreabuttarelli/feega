import json
import os
import signal
import subprocess
import sys
import time

import measure as m

WATCH = """
window.__heard = [];
for (const type of ['mousedown', 'click']) {
  addEventListener(type, (event) => window.__heard.push([type, event.isTrusted, Math.round(performance.now() - event.timeStamp), event.target.closest('[data-testid]')?.dataset.testid ?? event.target.tagName]), true);
}
window.__errors = [];
addEventListener('error', (event) => window.__errors.push(event.message));
addEventListener('unhandledrejection', (event) => window.__errors.push(String(event.reason)));
const kept = console.error;
console.error = (...words) => (window.__errors.push(words.map(String).join(' ').slice(0, 200)), kept(...words));
"""
STATE = """
await scene({ step: '%s', heard: window.__heard.splice(0), errors: window.__errors.splice(0).slice(0, 5), focus: document.activeElement?.tagName, menu: q('[data-testid="tab-plus"]')?.ariaExpanded, panel: Boolean(q('[data-testid="controls-panel"]')), boxes: Object.fromEntries(Object.entries({ plus: '[data-testid="tab-plus"]', input: '.chat-shell textarea', edit: '[data-testid="action-pill"] button:nth-of-type(2)', canvas: '[data-testid="canvas-open"]' }).map(([name, selector]) => { const box = q(selector)?.getBoundingClientRect(); return [name, box && [Math.round(box.x + Math.min(box.width / 2, 200)), Math.round(box.y + Math.min(box.height / 2, 200))]]; })) });
"""

KIND = sys.argv[1]
CPU_S = 10
SETTLE_S = 30

work = m.OUT / 'work' / f'clicks-{time.time_ns()}'
log = work / 'log'
before = set(m.processes())
command = [word for word in m.launch(KIND, work, log)]
probe = next(i for i, word in enumerate(command) if word.startswith('PROTO_PROBE='))
del command[probe - 1:probe + 1]
subprocess.run(command, check=True)
app = m.until(lambda: m.app_pid(KIND, before), 20)
members = {}


def play(text):
    (work / 'scene.js').write_text(text)
    time.sleep(1.5)


def state(name):
    play(f"(async () => {{ {(m.HERE / 'scenes/common.txt').read_text()} {STATE % name} }})(); 0;")
    found = [json.loads(line.split(' probe ', 1)[1]) for line in log.read_text().splitlines() if ' probe ' in line and f'"step":"{name}"' in line]
    print(json.dumps({key: value for key, value in (found[-1] if found else {'step': name, 'answer': None}).items() if key not in ('event', 'at')}), flush=True)
    return found[-1]['boxes'] if found else {}


def seconds(pid):
    words = subprocess.run(['ps', '-o', 'time=', '-p', str(pid)], capture_output=True, text=True).stdout.strip().split(':')
    return sum(float(word) * 60 ** place for place, word in enumerate(reversed(words))) if words != [''] else 0


def busy():
    names = m.tree(app)
    first = {pid: seconds(pid) for pid in names}
    time.sleep(CPU_S)
    used = [[names[pid].rsplit('/', 1)[-1], round((seconds(pid) - first[pid]) / CPU_S * 100)] for pid in names]
    print('cpu %', KIND, os.getloadavg()[0], sum(share for _, share in used), sorted([row for row in used if row[1] > 1], key=lambda row: -row[1]), flush=True)


try:
    time.sleep(SETTLE_S)
    busy()
    play(WATCH)
    boxes = state('start')
    for name in (['input', 'plus', 'edit', 'canvas'] if KIND == 'tauri' else []):
        if boxes.get(name):
            play(f'//click {boxes[name][0]} {boxes[name][1]}')
            play('0;')
        time.sleep(2)
        boxes = state(f'after-{name}') or boxes
    if KIND == 'tauri':
        play("document.querySelectorAll('iframe').forEach((one) => one.remove()); 0;")
        time.sleep(5)
        busy()
        for name in ['input', 'plus']:
            play(f'//click {boxes[name][0]} {boxes[name][1]} ')
            time.sleep(2)
            state(f'bare-{name}')
    print('\n'.join(line for line in log.read_text().splitlines() if ' click ' in line))
finally:
    members = m.tree(app)
    os.kill(app, signal.SIGTERM)
    time.sleep(4)
    for pid, name in members.items():
        if m.processes().get(pid, (0, ''))[1] == name:
            os.kill(pid, signal.SIGKILL)
