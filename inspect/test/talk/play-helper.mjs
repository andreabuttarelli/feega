import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const DICTATION_DIR = fileURLToPath(new URL('../../src/host/dictation/', import.meta.url));

const SWIFT_PLAY = `
func play(_ path: String) {
  guard let file = try? AVAudioFile(forReading: URL(fileURLWithPath: path)) else { fail("no-input") }
  listener = live ? listenerFor(locale) : nil
  emit(["event": "ready", "live": listener != nil])
  let format = file.processingFormat
  let frames = AVAudioFrameCount(format.sampleRate * 0.085)
  let timer = DispatchSource.makeTimerSource(queue: .main)
  timer.schedule(deadline: .now(), repeating: .milliseconds(85))
  timer.setEventHandler {
    guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames) else { return }
    try? file.read(into: buffer, frameCount: frames)
    if buffer.frameLength == 0 {
      buffer.frameLength = frames
      if let channel = buffer.floatChannelData?[0] { for i in 0..<Int(frames) { channel[i] = 0 } }
    }
    listener?.feed(buffer)
    guard let samples = buffer.floatChannelData?[0] else { return }
    let count = Int(buffer.frameLength)
    var sum: Float = 0
    for i in 0..<count { sum += samples[i] * samples[i] }
    emit(["event": "level", "v": min(1, Double((sum / Float(max(count, 1))).squareRoot()) * 6)])
  }
  playTimer = timer
  timer.resume()
}

`;

const PLAY_DISPATCH = `if let at = args.firstIndex(of: "--play"), at + 1 < args.count {
  play(args[at + 1])
  RunLoop.main.run()
}

`;

const FAST_RESULTS = ['[.volatileResults]', '[.volatileResults, .fastResults]'];

const patches = [
  ['let live = localeId != "-"', 'let live = localeId != "-"\nvar playTimer: DispatchSourceTimer?'],
  ['  engine.stop()\n  engine.inputNode.removeTap(onBus: 0)', '  if playTimer == nil {\n    engine.stop()\n    engine.inputNode.removeTap(onBus: 0)\n  }\n  playTimer?.cancel()'],
  ['signal(SIGINT, SIG_IGN)', `${SWIFT_PLAY}signal(SIGINT, SIG_IGN)`],
  ['switch AVCaptureDevice.authorizationStatus(for: .audio) {', `${PLAY_DISPATCH}switch AVCaptureDevice.authorizationStatus(for: .audio) {`]
];

export function playSourceOf(swift, fast = false) {
  return [...patches, ...(fast ? [FAST_RESULTS] : [])].reduce((source, [from, to]) => {
    if (!source.includes(from)) {
      throw new Error(`the helper source changed, patch anchor missing: ${from}`);
    }

    return source.replace(from, to);
  }, swift);
}

export async function buildPlayHelper(outDir) {
  const work = mkdtempSync(join(tmpdir(), 'feega-play-'));
  try {
    const bundle = join(work, 'sources.mjs');
    await build({ stdin: { contents: "export { DICTATE_SOURCE } from './dictate-source';", resolveDir: DICTATION_DIR, loader: 'ts' }, outfile: bundle, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
    const { DICTATE_SOURCE } = await import(pathToFileURL(bundle).href);
    mkdirSync(outDir, { recursive: true });
    const source = join(outDir, 'dictate-play.swift');
    const binary = join(outDir, 'dictate-play');
    writeFileSync(source, playSourceOf(DICTATE_SOURCE, process.env.FEEGA_PLAY_FAST === '1'));
    execFileSync('swiftc', ['-O', source, '-o', binary], { stdio: 'inherit' });

    return binary;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(await buildPlayHelper(process.argv[2]));
}
