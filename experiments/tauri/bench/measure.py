import ctypes
import json
import os
import re
import shutil
import signal
import statistics
import subprocess
import sys
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent
PROJECT = Path(os.environ['PROJECT_DIR']) if os.environ.get('PROJECT_DIR') else OUT / 'repo/landing'
RESULTS = OUT / 'results.jsonl'
CLI = OUT / 'npx/dist/cli.cjs'
ELECTRON = OUT / 'desktop/node_modules/electron/dist/Feega.app'
TAURI = OUT / 'Feega Tauri Experiment.app'
NODE = shutil.which('node')
LOAD_LIMIT = float(os.environ.get('LOAD_LIMIT', '8'))
READY_LIMIT_S = 180
REST_S = int(os.environ.get('REST_S', '5'))
QUIET_S = int(os.environ.get('QUIET_S', '60'))
SAMPLE_S = 3
FRONT = os.environ.get('FRONT') == '1'
MODE_PROBES = {'full': 'probe.js', 'rest': 'rest-probe.js'}
PACES = ['rest', 'pan', 'zoom', 'type', 'edge', 'rest-no-frames', 'pan-no-frames', 'rest-frames-gone', 'pan-frames-gone', 'rest-no-blur', 'pan-no-blur']
SCENE_S = 6
KINDS = os.environ.get('KINDS', 'tauri,electron-min,electron-app').split(',')
MEGABYTE = 1024 * 1024

libsystem = ctypes.CDLL('/usr/lib/libSystem.dylib')
libsystem.responsibility_get_pid_responsible_for_pid.argtypes = [ctypes.c_int]
RUSAGE_V4 = 4
FOOTPRINT_WORD = 9


def footprint(pid):
    words = (ctypes.c_uint64 * 64)()
    failed = libsystem.proc_pid_rusage(pid, RUSAGE_V4, ctypes.byref(words))
    return None if failed else words[FOOTPRINT_WORD] / MEGABYTE


def processes():
    rows = subprocess.run(['ps', '-axo', 'pid=,ppid=,comm='], capture_output=True, text=True).stdout.splitlines()
    return {int(pid): (int(parent), name) for pid, parent, name in (row.split(None, 2) for row in rows)}


def tree(app):
    table = processes()
    members = {app}
    grown = True
    while grown:
        more = {pid for pid, (parent, _) in table.items() if parent in members} - members
        more |= {pid for pid in table if pid not in members and libsystem.responsibility_get_pid_responsible_for_pid(pid) in members}
        members |= more
        grown = bool(more)
    return {pid: table[pid][1] for pid in members if pid in table}


def memory(app):
    rows = [(Path(name).name, footprint(pid)) for pid, name in tree(app).items()]
    return {'total': round(sum(size or 0 for _, size in rows)), 'unread': sum(size is None for _, size in rows), 'by': sorted([[name, round(size or 0)] for name, size in rows], key=lambda row: -row[1])}


def heard(log):
    found = {}
    lines = log.read_text().splitlines() if log.exists() else []
    for line in lines:
        at, event, detail = (line.split(' ', 2) + ['', ''])[:3]
        if event == 'probe':
            data = json.loads(detail)
            found.setdefault(data['event'], data)
        elif event == 'main':
            found.setdefault('main', {'at': int(at)})
        elif event == 'profile':
            found['profile'] = detail
    return found


def launch(kind, work, log, mode='full'):
    user = work / 'user'
    user.mkdir(parents=True)
    (user / 'settings.json').write_text(json.dumps({'openDirs': [str(PROJECT)], 'skipped': True, 'onboarded': True, 'createdProject': True, 'inviteDismissed': True}))
    (user / 'editor-settings.json').write_text(json.dumps({'feegaInspect.layout': 'chat'}))
    config = work / 'home/.config/feega'
    config.mkdir(parents=True)
    (config / 'onboarding.json').write_text(json.dumps({'seen': 'seen'}))
    env = {
        'PATH': os.environ['PATH'], 'FEEGA_TELEMETRY': '0', 'DO_NOT_TRACK': '1', 'FEEGA_LAYOUT': 'chat',
        'FEEGA_HOME': work / 'home', 'FEEGA_RUNS_DIR': work / 'runs',
        'PROTO_NODE': NODE, 'PROTO_CLI': CLI, 'PROTO_PROJECT': PROJECT, 'PROTO_DATA': user,
        'PROTO_USER': user, 'PROTO_PROBE': HERE / MODE_PROBES[mode], 'PROTO_LOG': log, 'PROTO_SCENE': work / 'scene.js',
    }
    flags = [flag for name, value in env.items() for flag in ('--env', f'{name}={value}')]
    if kind == 'tauri':
        return ['open', *([] if FRONT else ['-g']), '-n', '-a', str(TAURI), *flags, '--stdout', str(log), '--stderr', str(work / 'err')]
    entry = OUT / 'electron-min' if kind == 'electron-min' else OUT / 'desktop'
    return ['open', *([] if FRONT else ['-g']), '-n', '-a', str(ELECTRON), *flags, '--stdout', str(work / 'std'), '--stderr', str(work / 'err'), '--args', '--use-mock-keychain', '-r', str(HERE / 'electron-hook.cjs'), str(entry), f'--user-data-dir={user}']


def app_pid(kind, before):
    wanted = str(TAURI if kind == 'tauri' else ELECTRON) + '/Contents/MacOS/'
    fresh = [pid for pid, (parent, name) in processes().items() if parent == 1 and pid not in before and name.startswith(wanted)]
    return fresh[0] if fresh else None


def until(check, limit):
    end = time.time() + limit
    while time.time() < end:
        found = check()
        if found:
            return found
        time.sleep(0.2)
    return None


def shot(app, file):
    windows = subprocess.run(['swift', str(HERE / 'window-of.swift'), str(app)], capture_output=True, text=True).stdout.split()
    for number in windows[:1]:
        subprocess.run(['screencapture', '-x', '-o', '-l', number, str(file)])


def play(folder, work, app, kind):
    for scene in sorted((HERE / 'scenes').glob('*.js')):
        code = (HERE / 'scenes/common.txt').read_text() + scene.read_text()
        (work / 'scene.js').write_text(f'(async () => {{ {code} }})().catch((error) => scene({{ failed: String(error) }})); 0;')
        time.sleep(SCENE_S)
        shot(app, Path(folder) / f'{scene.stem}-{kind}.png')


def editors(app):
    pids = list(tree(app))
    rows = subprocess.run(['ps', '-o', 'command=', '-p', ','.join(map(str, pids))], capture_output=True, text=True).stdout.splitlines()
    return sorted(row.split('--no-open')[0].split()[-2:] and ' '.join(part.replace(str(OUT), '$LAB') for part in row.split('--no-open')[0].split()[-2:]) for row in rows if 'cli.cjs' in row)


def cpu_seconds(pids):
    rows = subprocess.run(['ps', '-o', 'pid=,time=', '-p', ','.join(map(str, pids))], capture_output=True, text=True).stdout.splitlines()
    found = {}
    for row in rows:
        pid, clock = row.split()
        found[int(pid)] = sum(float(word) * 60 ** place for place, word in enumerate(reversed(clock.split(':'))))
    return found


class Peak:
    def __init__(self, app):
        self.app = app
        self.best = 0
        self.stop = threading.Event()
        self.thread = threading.Thread(target=self.watch, daemon=True)
        self.thread.start()

    def watch(self):
        while not self.stop.is_set():
            self.best = max(self.best, memory(self.app)['total'])
            self.stop.wait(SAMPLE_S)

    def end(self):
        self.stop.set()
        self.thread.join()
        return self.best


def run(kind, picture=None, scenes=None, mode='full'):
    work = OUT / 'work' / f'{kind}-{time.time_ns()}'
    log = work / 'log'
    command = launch(kind, work, log, mode)
    before = set(processes())
    load = os.getloadavg()[0]
    started = time.time() * 1000
    subprocess.run(command, check=True)
    app = until(lambda: app_pid(kind, before), 20)
    if app is None:
        return {'kind': kind, 'failed': 'no process'}
    members = {}
    cpu = None
    peak = Peak(app)
    try:
        until(lambda: 'site-ready' in heard(log), READY_LIMIT_S)
        if mode == 'rest':
            done = True
            first = cpu_seconds(list(tree(app)))
            time.sleep(QUIET_S)
            last = cpu_seconds(list(first))
            cpu = round(sum(last[pid] - first[pid] for pid in first if pid in last) / QUIET_S * 100, 2)
        else:
            done = until(lambda: 'done' in heard(log), 90)
            time.sleep(REST_S)
        used = memory(app)
        served = editors(app)
        scenes and play(scenes, work, app, kind)
        picture and shot(app, picture)
        members = tree(app)
        events = heard(log)
    finally:
        top = peak.end()
        members = members or tree(app)
        os.kill(app, signal.SIGTERM)
        until(lambda: app not in processes(), 8)
        for pid, name in members.items():
            if processes().get(pid, (0, ''))[1] == name:
                os.kill(pid, signal.SIGKILL)
    if scenes:
        print(log.read_text()[log.read_text().find('scene-') - 60:] if 'scene-' in log.read_text() else 'no scene ran')
        return None
    since = lambda name: round(events[name]['at'] - started) if name in events else None
    result = {
        'kind': kind, 'mode': mode, 'project': PROJECT.name, 'load': [round(load, 1), round(os.getloadavg()[0], 1)], 'done': bool(done),
        'main': since('main'), 'editor': since('editor-open'), 'site': since('site-ready'),
        'memory': used, 'editors': served, 'peak': top, 'cpu': cpu, 'frames': events.get('frames'), 'stall': events.get('stall', {}).get('worst'),
        **{name: events.get(name) for name in PACES}, 'error': events.get('error'), 'profile': events.get('profile'),
    }
    with RESULTS.open('a') as file:
        file.write(json.dumps(result) + '\n')
    return result


def summary():
    rows = [row for row in map(json.loads, RESULTS.read_text().splitlines()) if row.get('project', PROJECT.name) == PROJECT.name]
    spread = lambda values: f'{statistics.median(values):.0f} ({min(values):.0f}-{max(values):.0f}) n={len(values)}' if values else 'none'
    for kind in KINDS:
        mine = [row for row in rows if row['kind'] == kind and row.get('done') and row.get('mode', 'full') == 'full']
        resting = [row for row in rows if row['kind'] == kind and row.get('done') and row.get('mode') == 'rest']
        quiet = [row for row in mine if max(row['load']) < LOAD_LIMIT]
        print(kind)
        print('  rest 60 s: memory MB', spread([row['memory']['total'] for row in resting]), '| peak MB', spread([row['peak'] for row in resting]), '| cpu % of one core', spread([row['cpu'] for row in resting]))
        print('  probe run: memory MB', spread([row['memory']['total'] for row in mine]), '| peak MB', spread([row['peak'] for row in mine]))
        for name in ['main', 'editor', 'site']:
            print(f'  {name} ms', spread([row[name] for row in quiet if row[name] is not None]))
        print('  stall ms', spread([block['blocked'] for row in quiet for block in row['stall'] or [] if block.get('ran')]))
        for name in PACES:
            print(f'  {name} p50 ms', spread([row[name]['p50'] for row in quiet if row[name]]), '| p95', spread([row[name]['p95'] for row in quiet if row[name]]))


if __name__ == '__main__':
    action = sys.argv[1]
    if action == 'one':
        print(json.dumps(run(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None, mode=os.environ.get('MODE', 'full'))))
    elif action == 'scenes':
        run(sys.argv[2], scenes=sys.argv[3])
    elif action == 'summary':
        summary()
    else:
        for round_ in range(int(action)):
            kinds = KINDS[round_ % len(KINDS):] + KINDS[:round_ % len(KINDS)]
            for kind in kinds:
                for mode in ['full', 'rest']:
                    if os.getloadavg()[0] >= LOAD_LIMIT:
                        sys.exit(f'load {os.getloadavg()[0]:.1f} is over {LOAD_LIMIT}; run again later')
                    print(json.dumps(run(kind, mode=mode)), flush=True)
        summary()
