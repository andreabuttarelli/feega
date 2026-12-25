import json
import os
import signal
import subprocess
import sys
import time
from urllib.parse import unquote

import measure as m

QUIET_S = 30
work = m.OUT / 'work' / f'idle-{time.time_ns()}'
log = work / 'log'
before = set(m.processes())
command = [word.replace('probe.js', 'idle.js') for word in m.launch('tauri', work, log)]
if 'bare' in sys.argv:
    at = next(i for i, word in enumerate(command) if word.startswith('PROTO_PROBE='))
    del command[at - 1:at + 1]
subprocess.run(command, check=True)
app = m.until(lambda: m.app_pid('tauri', before), 20)


def seconds(pid):
    words = subprocess.run(['ps', '-o', 'time=', '-p', str(pid)], capture_output=True, text=True).stdout.strip().split(':')
    return sum(float(word) * 60 ** place for place, word in enumerate(reversed(words)))


try:
    m.until(lambda: 'editor ready on' in log.read_text(), 90)
    time.sleep(QUIET_S)
    web = next(pid for pid, name in m.tree(app).items() if 'WebContent' in name)
    first = seconds(web)
    subprocess.run(['sample', str(web), '5', '-file', str(work / 'sample.txt')], capture_output=True)
    time.sleep(5)
    print('web cpu %', round((seconds(web) - first) * 10), 'over about 10 s, load', os.getloadavg()[0])
    if 'bare' not in sys.argv:
        (work / 'scene.js').write_text("""(async () => {
          const text = encodeURIComponent(JSON.stringify(await window.__idle(10000)));
          for (let i = 0; i < text.length; i += 700) {
            document.title = `part:${i / 700}:${text.slice(i, i + 700)}`;
            await new Promise((done) => setTimeout(done, 150));
          }
          document.title = 'part:end';
        })(); 0;""")
        m.until(lambda: ' part end' in log.read_text(), 60)
        parts = [line.split(' part ', 1)[1].split(':', 1) for line in log.read_text().splitlines() if ' part ' in line and ':' in line.split(' part ', 1)[1]]
        found = json.loads(unquote(''.join(text for _, text in parts)))
        for row in [found.pop('mine'), *found.pop('frames'), found]:
            print(json.dumps(row))
    print('sample', work / 'sample.txt')
finally:
    members = m.tree(app)
    os.kill(app, signal.SIGTERM)
    time.sleep(4)
    for pid, name in members.items():
        if m.processes().get(pid, (0, ''))[1] == name:
            os.kill(pid, signal.SIGKILL)
