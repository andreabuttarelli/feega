import json
import os
import signal
import subprocess
import sys
import time
from urllib.parse import unquote

import measure as m

SETTLE_S = int(os.environ.get('SETTLE_S', '40'))
MODES = {
    'none': [],
    'move': [f'move {880 + i * 12} {420 + i * 4}' for i in range(20)],
    'wheel': ['move 1000 480', 'wheel 1000 480 0 1', *['wheel 1000 480 -30 2' for _ in range(20)], 'wheel 1000 480 0 4'],
    'click': ['click 1000 480'],
    'long': [step for turn in range(40) for step in ([f'move {900 + turn * 8} {400 + turn * 3}', 'wheel 1000 480 0 1'] + ['wheel 1000 480 -20 2'] * 8 + ['wheel 1000 480 0 4'] + ([f'click 1000 {440 + turn}'] if turn % 8 == 0 else []))],
}
SEND = """
const text = encodeURIComponent(JSON.stringify(found));
for (let i = 0; i < text.length; i += 700) {
  document.title = `part:%s:${text.slice(i, i + 700)}`;
  await new Promise((done) => setTimeout(done, 400));
}
document.title = 'part:%s:end';
"""


class Window:
    def __init__(self):
        self.work = m.OUT / 'work' / f'freeze-{time.time_ns()}'
        self.log = self.work / 'log'
        self.turn = 0
        before = set(m.processes())
        command = [word.replace('probe.js', 'idle.js') for word in m.launch('tauri', self.work, self.log)]
        subprocess.run(command, check=True)
        self.app = m.until(lambda: m.app_pid('tauri', before), 20)
        m.until(lambda: 'editor ready on' in self.log.read_text(), 90)
        time.sleep(SETTLE_S)

    def native(self, steps):
        self.turn += 1
        (self.work / 'scene.js').write_text('//input\n' + '\n'.join(steps) + '\n' * self.turn)
        time.sleep(0.6 + 0.07 * len(steps))

    def ask(self, code, limit=30):
        self.turn += 1
        mark = f'q{self.turn}'
        (self.work / 'scene.js').write_text(f'(async () => {{ const found = await (async () => {{ {code} }})().catch(String); {SEND % (mark, mark)} }})(); 0;')
        if not m.until(lambda: f' part {mark}:end' in self.log.read_text(), limit):
            return 'NO ANSWER'
        lines = [line.split(f' part {mark}:', 1)[1] for line in self.log.read_text().splitlines() if f' part {mark}:' in line]
        return json.loads(unquote(''.join(lines[:-1]))) if lines[:-1] else 'TITLE LOST'

    def press(self, selector):
        at = self.ask(f'const box = document.querySelector({json.dumps(selector)}).getBoundingClientRect(); window.__got = []; window.__ear ??= addEventListener("mousedown", (event) => window.__got.push(event.target.closest("[data-testid]")?.dataset.testid), true) ?? 1; document.activeElement?.blur(); return [box.x + Math.min(box.width / 2, 80), box.y + box.height / 2];')
        if isinstance(at, str):
            return at
        self.native(['focus', f'click {at[0]:.0f} {at[1]:.0f}'])
        time.sleep(1)
        return self.ask('return { got: window.__got, focus: document.activeElement?.tagName };')

    def controls(self):
        return {name: self.press(selector) for name, selector in {'composer': '.chat-shell textarea', 'plus': '[data-testid="tab-plus"]', 'pill': '[data-testid="pill-more"]'}.items()}

    def web(self):
        return next(pid for pid, name in m.tree(self.app).items() if 'WebContent' in name)

    def close(self):
        members = m.tree(self.app)
        os.kill(self.app, signal.SIGTERM)
        time.sleep(3)
        for pid, name in members.items():
            if m.processes().get(pid, (0, ''))[1] == name:
                os.kill(pid, signal.SIGKILL)


if __name__ == '__main__':
    for mode in sys.argv[1].split(','):
        window = Window()
        try:
            print(mode, 'load', os.getloadavg()[0], 'before', json.dumps(window.controls()), flush=True)
            if len(sys.argv) > 2:
                window.ask(sys.argv[2])
            window.native(['focus', *MODES[mode]])
            time.sleep(1)
            print(mode, 'after', json.dumps(window.controls()), flush=True)
            subprocess.run(['sample', str(window.web()), '3', '-file', str(window.work / 'sample.txt')], capture_output=True)
            rows = window.ask('return await window.__idle(3000);')
            print('  3 s editor', json.dumps(rows if isinstance(rows, str) else [rows['mine']['messages'], rows['mine']['raf'], rows['focus'], rows['visible'], rows['gaps']]))
            for row in [] if isinstance(rows, str) else rows['frames']:
                row['messages'] and print('  3 s frame', row['path'], row['inner'], json.dumps(row['messages']))
            print('  sample', window.work / 'sample.txt', flush=True)
        finally:
            window.close()
