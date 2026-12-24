import { spawn as spawnProcess } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { ToView, VoiceTalkAction, type ViewMessage } from '../../src/messages.ts';
import { converse } from '../../src/host/dictation/converse.ts';
import { HelperEventKind, helperEventOf, type HelperEvent } from '../../src/host/dictation/dictation-events.ts';

type Item = { id: string; locale: string; kind: string; words: string; file: string; speechEndMs: number };

type Outcome = { id: string; kind: string; locale: string; turns: string[]; delayMs: number | null; verdict: string; turnAtMs: number | null; speechEndMs: number };

const TAIL_WATCH_MS = 3500;
const MAX_WAIT_MS = 16_000;
const FINISHED_WAIT_MS = 900;
const CONTINUING_WAIT_MS = 2000;
const LATE_GRACE_MS = 1500;

const normal = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function runOne(item: Item, helper: string): Promise<Outcome> {
  const posted: { at: number; message: ViewMessage }[] = [];
  let began = 0;
  let count = 0;

  const talk = converse({
    ready: async () => true,
    recordingPath: () => `/dev/null.${(count += 1)}`,
    spawn: async (on, _audio) => {
      const child = spawnProcess(helper, [item.locale, '--play', item.file], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
      let exited = false;
      const done = () => {
        if (!exited) {
          exited = true;
          on({ kind: HelperEventKind.Exit });
        }
      };
      createInterface({ input: child.stdout }).on('line', (line) => {
        const event: HelperEvent | null = helperEventOf(line);
        if (!event) {
          return;
        }
        if (event.kind === HelperEventKind.Ready && began === 0) {
          began = Date.now();
        }
        event.kind === HelperEventKind.Exit ? done() : on(event);
      });
      child.on('exit', done);

      return { stop: () => void child.kill('SIGINT') };
    },
    transcribe: async () => null,
    stream: () => () => undefined,
    remove: async () => undefined,
    post: (message) => void posted.push({ at: Date.now(), message }),
    clock: () => Date.now(),
    every: (run, ms) => {
      const timer = setInterval(run, ms);

      return () => clearInterval(timer);
    }
  });

  await talk.act(VoiceTalkAction.StartLocked);
  const turnsNow = () => posted.filter(({ message }) => message.kind === ToView.VoiceTurn);
  const deadline = Date.now() + MAX_WAIT_MS;
  while (turnsNow().length === 0 && Date.now() < deadline) {
    await pause(50);
  }
  await pause(TAIL_WATCH_MS);
  await talk.act(VoiceTalkAction.Cancel);
  await pause(300);

  const turns = turnsNow();
  const texts = turns.map(({ message }) => (message as { text: string }).text);
  const delayMs = turns.length > 0 ? turns[0].at - began - item.speechEndMs : null;
  const expected = normal(item.words);
  const first = normal(texts[0] ?? '');
  const tailSaid = first.includes(expected.at(-1) ?? '');
  const waited = item.kind === 'continuing' ? CONTINUING_WAIT_MS : FINISHED_WAIT_MS;
  let verdict = 'ok';
  if (turns.length === 0) {
    verdict = 'never-sent';
  } else if (turns.length > 1 || (delayMs ?? 0) < 0 || !tailSaid) {
    verdict = 'cut-early';
  } else if ((delayMs ?? 0) > waited + LATE_GRACE_MS) {
    verdict = 'late';
  }

  return { id: item.id, kind: item.kind, locale: item.locale, turns: texts, delayMs, verdict, turnAtMs: turns.length > 0 ? turns[0].at - began : null, speechEndMs: item.speechEndMs };
}

const [, , manifestPath, helper, outPath] = process.argv;
const items: Item[] = JSON.parse(readFileSync(manifestPath, 'utf8'));
const outcomes: Outcome[] = [];
for (const item of items) {
  const outcome = await runOne(item, helper);
  outcomes.push(outcome);
  console.log(`${outcome.id.padEnd(22)} at ${String(outcome.turnAtMs).padStart(6)} end ${String(outcome.speechEndMs).padStart(6)} ${String(outcome.delayMs ?? '-').padStart(6)} ms  ${outcome.verdict.padEnd(10)} ${JSON.stringify(outcome.turns)}`);
}
writeFileSync(outPath, JSON.stringify(outcomes, null, 2));
const delays = outcomes.filter((outcome) => outcome.verdict === 'ok' && outcome.delayMs !== null).map((outcome) => outcome.delayMs as number).sort((a, b) => a - b);
console.log(`ok ${delays.length}/${outcomes.length}, median ${delays[Math.floor(delays.length / 2)]} ms, max ${delays.at(-1)} ms, early ${outcomes.filter((o) => o.verdict === 'cut-early').length}, late ${outcomes.filter((o) => o.verdict === 'late').length}, never ${outcomes.filter((o) => o.verdict === 'never-sent').length}`);
process.exit(0);
