import { spawn as spawnProcess } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { ToView, TurnHow, VoiceTalkAction, type ViewMessage } from '../../src/messages.ts';
import { converse } from '../../src/host/dictation/converse.ts';
import { HelperEventKind, helperEventOf, type HelperEvent } from '../../src/host/dictation/dictation-events.ts';

type Item = { id: string; locale: string; kind: string; words: string; file: string; speechEndMs: number };

type Outcome = { id: string; kind: string; locale: string; turns: string[]; delayMs: number | null; firstWordMs: number | null; verdict: string; turnAtMs: number | null; speechEndMs: number };

type Posted = { at: number; text: string; how: TurnHow };

const TAIL_WATCH_MS = 3500;
const MAX_WAIT_MS = 16_000;
const LEAD_MS = 1000;
const WARM_SETTLE_MS = 4000;
const LATE_GRACE_MS = 1500;
const WAIT_MS: Record<string, number> = { finished: 1300, 'mid-pause': 1300, hard: 1300, continuing: 2200, command: 800 };
const WARM = process.env.MEASURE_WARM === '1';

const normal = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const COMPLETE_SHARE = 0.75;

function merged(turns: Posted[]): Posted[] {
  return turns.reduce<Posted[]>((all, turn) => {
    const last = all.at(-1);
    if (!last || turn.how === TurnHow.New) {
      return [...all, turn];
    }
    if (turn.how === TurnHow.Replaces) {
      return [...all.slice(0, -1), { at: turn.at, text: turn.text, how: last.how }];
    }

    return [...all.slice(0, -1), { at: turn.at, text: `${last.text} ${turn.text}`, how: last.how }];
  }, []);
}

function judged(item: Item, turns: Posted[], began: number) {
  const expected = normal(item.words);
  const all = merged(turns);
  const last = all.at(-1);
  const delayMs = last ? last.at - began - item.speechEndMs : null;
  const said = new Set(normal(all[0]?.text ?? ''));
  const complete = expected.filter((word) => said.has(word)).length / expected.length >= COMPLETE_SHARE;
  const waited = WAIT_MS[item.kind] ?? WAIT_MS.finished;
  const touched = turns.some((turn) => turn.how !== TurnHow.New);
  if (turns.length === 0) {
    return { verdict: 'never-sent', delayMs };
  }
  if (all.length > 1 || !complete || (delayMs ?? 0) < 0) {
    return { verdict: 'cut', delayMs };
  }
  if ((delayMs ?? 0) > waited + LATE_GRACE_MS) {
    return { verdict: touched ? 'fixed-late' : 'late', delayMs };
  }

  return { verdict: touched ? 'fixed' : 'ok', delayMs };
}

async function runOne(item: Item, helper: string): Promise<Outcome> {
  const posted: { at: number; message: ViewMessage }[] = [];
  let began = 0;
  let firstTextAt = 0;
  let count = 0;

  const launch = (on: (event: HelperEvent) => void, extra: string[]) => {
    const child = spawnProcess(helper, [item.locale, '--play', item.file, ...extra], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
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
      if (event.kind === HelperEventKind.Text && event.text && firstTextAt === 0) {
        firstTextAt = Date.now();
      }
      event.kind === HelperEventKind.Exit ? done() : on(event);
    });
    child.on('exit', done);

    return { stop: () => void child.kill('SIGINT'), wake: () => void child.kill('SIGUSR1') };
  };

  const talk = converse({
    ready: async () => true,
    recordingPath: () => `/dev/null.${(count += 1)}`,
    spawn: async (on) => launch(on, []),
    warm: WARM ? async (on) => launch(on, ['--warm']) : undefined,
    after: () => () => undefined,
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

  if (WARM) {
    await talk.act(VoiceTalkAction.Warm);
    await pause(WARM_SETTLE_MS);
  }
  await talk.act(VoiceTalkAction.StartLocked);
  const turnsNow = (): Posted[] =>
    posted
      .filter(({ message }) => message.kind === ToView.VoiceTurn)
      .map(({ at, message }) => ({ at, text: (message as { text: string }).text, how: (message as { how: TurnHow }).how }));
  const deadline = Date.now() + MAX_WAIT_MS;
  while (turnsNow().length === 0 && Date.now() < deadline) {
    await pause(50);
  }
  await pause(TAIL_WATCH_MS);
  await talk.act(VoiceTalkAction.Cancel);
  await pause(300);

  const turns = turnsNow();
  const { verdict, delayMs } = judged(item, turns, began);

  return {
    id: item.id,
    kind: item.kind,
    locale: item.locale,
    turns: turns.map((turn) => (turn.how === TurnHow.New ? turn.text : `${turn.how === TurnHow.Joins ? '+' : '~'}${turn.text}`)),
    delayMs,
    firstWordMs: firstTextAt > 0 ? firstTextAt - began - LEAD_MS : null,
    verdict,
    turnAtMs: turns.length > 0 ? turns[0].at - began : null,
    speechEndMs: item.speechEndMs
  };
}

const [, , manifestPath, helper, outPath] = process.argv;
const items: Item[] = JSON.parse(readFileSync(manifestPath, 'utf8'));
const outcomes: Outcome[] = [];
for (const item of items) {
  const outcome = await runOne(item, helper);
  outcomes.push(outcome);
  console.log(`${outcome.id.padEnd(22)} first ${String(outcome.firstWordMs ?? '-').padStart(6)} end ${String(outcome.speechEndMs).padStart(6)} delay ${String(outcome.delayMs ?? '-').padStart(6)} ms  ${outcome.verdict.padEnd(11)} ${JSON.stringify(outcome.turns)}`);
}
writeFileSync(outPath, JSON.stringify(outcomes, null, 2));
const sorted = (values: number[]) => [...values].sort((a, b) => a - b);
const median = (values: number[]) => sorted(values)[Math.floor(values.length / 2)];
const timed = outcomes.filter((outcome) => ['ok', 'fixed'].includes(outcome.verdict) && outcome.delayMs !== null).map((outcome) => outcome.delayMs as number);
const firsts = outcomes.filter((outcome) => outcome.firstWordMs !== null).map((outcome) => outcome.firstWordMs as number);
const count = (name: string) => outcomes.filter((outcome) => outcome.verdict === name).length;
console.log(`ok ${count('ok')} fixed ${count('fixed')} late ${count('late') + count('fixed-late')} cut ${count('cut')} never ${count('never-sent')} of ${outcomes.length}; delay median ${median(timed)} max ${sorted(timed).at(-1)} ms; first word median ${median(firsts)} max ${sorted(firsts).at(-1)} ms`);
process.exit(0);
