export const DICTATE_SOURCE = `import AVFoundation
import Foundation
import Speech

setvbuf(stdout, nil, _IOLBF, 0)

func emit(_ event: [String: Any]) {
  guard let data = try? JSONSerialization.data(withJSONObject: event), let line = String(data: data, encoding: .utf8) else { return }
  print(line)
}

func quit() -> Never {
  emit(["event": "exit"])
  exit(0)
}

func fail(_ code: String) -> Never {
  emit(["event": "error", "code": code])
  quit()
}

emit(["event": "pid", "pid": Int(getpid())])

let args = CommandLine.arguments
let localeId = args.count > 1 ? args[1] : Locale.current.identifier
let locale = Locale(identifier: localeId)
let recordIndex = args.firstIndex(of: "--record")
let recordPath = recordIndex.flatMap { $0 + 1 < args.count ? args[$0 + 1] : nil }
let filePath = args.count > 2 && !args[2].hasPrefix("--") ? args[2] : nil
let checkOnly = args.contains("--check")
let live = localeId != "-"
let warm = args.contains("--warm")
let hostPidIndex = args.firstIndex(of: "--host-pid")
let hostPid = hostPidIndex.flatMap { $0 + 1 < args.count ? Int32(args[$0 + 1]) : nil }
var micOpen = false

let hostWatch = DispatchSource.makeTimerSource(queue: .global())
if let hostPid = hostPid {
  hostWatch.schedule(deadline: .now() + 2, repeating: 2)
  hostWatch.setEventHandler {
    if kill(hostPid, 0) != 0 && errno == ESRCH { exit(0) }
  }
}
hostWatch.resume()

signal(SIGTERM, SIG_IGN)
let terminate = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .global())
terminate.setEventHandler {
  if !micOpen { exit(0) }
  DispatchQueue.main.async { finish() }
}
terminate.resume()

protocol Listener: AnyObject {
  func feed(_ buffer: AVAudioPCMBuffer)
  func end()
}

enum Brain {
  case analyzer
  case legacy
}

func analyzerInstalled(_ locale: Locale) -> Bool {
#if compiler(>=6.2)
  if #available(macOS 26.0, *) {
    let done = DispatchSemaphore(value: 0)
    var found = false
    Task.detached {
      let installed = await SpeechTranscriber.installedLocales
      let wanted = locale.identifier(.bcp47)
      found = SpeechTranscriber.isAvailable && installed.contains { $0.identifier(.bcp47) == wanted }
      done.signal()
    }
    done.wait()
    return found
  }
#endif
  return false
}

func legacyRecognizer(_ locale: Locale) -> SFSpeechRecognizer? {
  guard let found = SFSpeechRecognizer(locale: locale), found.isAvailable, found.supportsOnDeviceRecognition else { return nil }
  return found
}

func chooseBrain(_ locale: Locale) -> Brain? {
  if analyzerInstalled(locale) { return .analyzer }
  if legacyRecognizer(locale) != nil { return .legacy }
  return nil
}

func speechAllowed() -> Bool {
  let authorised = DispatchSemaphore(value: 0)
  var status = SFSpeechRecognizerAuthorizationStatus.notDetermined
  SFSpeechRecognizer.requestAuthorization { granted in
    status = granted
    authorised.signal()
  }
  authorised.wait()
  return status == .authorized
}

func segmentsOf(_ result: SFSpeechRecognitionResult) -> [[String: Any]] {
  result.bestTranscription.segments.map { ["text": $0.substring, "t": $0.timestamp, "d": $0.duration] as [String: Any] }
}

func report(_ result: SFSpeechRecognitionResult?, _ error: Error?) {
  if let result = result {
    emit(["event": "text", "text": result.bestTranscription.formattedString, "final": result.isFinal, "segments": segmentsOf(result)])
    if result.isFinal { quit() }
    return
  }
  if error != nil { quit() }
}

final class Legacy: Listener {
  let request = SFSpeechAudioBufferRecognitionRequest()
  var task: SFSpeechRecognitionTask?

  init(_ recognizer: SFSpeechRecognizer) {
    request.requiresOnDeviceRecognition = true
    request.shouldReportPartialResults = true
    task = recognizer.recognitionTask(with: request) { result, error in report(result, error) }
  }

  func feed(_ buffer: AVAudioPCMBuffer) { request.append(buffer) }
  func end() { request.endAudio() }
}

func legacyFile(_ recognizer: SFSpeechRecognizer, _ path: String) {
  let request = SFSpeechURLRecognitionRequest(url: URL(fileURLWithPath: path))
  request.requiresOnDeviceRecognition = true
  request.shouldReportPartialResults = true
  _ = recognizer.recognitionTask(with: request) { result, error in report(result, error) }
}

#if compiler(>=6.2)
@available(macOS 26.0, *)
final class Analyzer: Listener {
  let transcriber: SpeechTranscriber
  let analyzer: SpeechAnalyzer
  let input: AsyncStream<AnalyzerInput>.Continuation
  let stream: AsyncStream<AnalyzerInput>
  var target: AVAudioFormat?
  var converter: AVAudioConverter?

  init(_ locale: Locale, partials: Bool) {
    transcriber = SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: partials ? [.volatileResults, .fastResults] : [], attributeOptions: [.audioTimeRange])
    analyzer = SpeechAnalyzer(modules: [transcriber], options: SpeechAnalyzer.Options(priority: .userInitiated, modelRetention: .processLifetime))
    (stream, input) = AsyncStream.makeStream(of: AnalyzerInput.self)
  }

  func read() async {
    var committed = ""
    var words: [[String: Any]] = []
    do {
      for try await result in transcriber.results {
        let text = String(result.text.characters).trimmingCharacters(in: .whitespacesAndNewlines)
        if result.isFinal {
          committed = committed.isEmpty ? text : committed + " " + text
          words += segments(result.text)
          emit(["event": "text", "text": committed, "final": false, "segments": words])
        } else {
          emit(["event": "text", "text": committed.isEmpty ? text : committed + " " + text, "final": false, "segments": words])
        }
      }
    } catch {
      if committed.isEmpty { fail("unavailable") }
    }
    emit(["event": "text", "text": committed, "final": true, "segments": words])
    quit()
  }

  func segments(_ text: AttributedString) -> [[String: Any]] {
    text.runs.compactMap { run in
      guard let range = run.audioTimeRange else { return nil }
      return ["text": String(text[run.range].characters).trimmingCharacters(in: .whitespacesAndNewlines), "t": range.start.seconds, "d": range.duration.seconds] as [String: Any]
    }
  }

  func prepare() async -> Bool {
    target = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber])
    try? await analyzer.prepareToAnalyze(in: target)
    return target != nil
  }

  func feed(_ buffer: AVAudioPCMBuffer) {
    guard let target = target else { return }
    if converter == nil || converter?.inputFormat != buffer.format { converter = AVAudioConverter(from: buffer.format, to: target) }
    guard let converter = converter else { return }
    let capacity = AVAudioFrameCount(Double(buffer.frameLength) * target.sampleRate / buffer.format.sampleRate) + 32
    guard let out = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: capacity) else { return }
    var supplied = false
    var failure: NSError?
    converter.convert(to: out, error: &failure) { _, status in
      if supplied {
        status.pointee = .noDataNow
        return nil
      }
      supplied = true
      status.pointee = .haveData
      return buffer
    }
    if failure == nil && out.frameLength > 0 { input.yield(AnalyzerInput(buffer: out)) }
  }

  func begin() {
    Task.detached { await self.read() }
    Task.detached {
      do { try await self.analyzer.start(inputSequence: self.stream) } catch { fail("unavailable") }
    }
  }

  func end() {
    input.finish()
    Task.detached { try? await self.analyzer.finalizeAndFinishThroughEndOfInput() }
  }

  func file(_ path: String) {
    Task.detached { await self.read() }
    Task.detached {
      do {
        let audio = try AVAudioFile(forReading: URL(fileURLWithPath: path))
        try await self.analyzer.start(inputAudioFile: audio, finishAfterFile: true)
      } catch { fail("unavailable") }
    }
  }
}

@available(macOS 26.0, *)
func analyzerListener(_ locale: Locale) -> Listener? {
  let ready = DispatchSemaphore(value: 0)
  let listener = Analyzer(locale, partials: true)
  var prepared = false
  Task.detached {
    prepared = await listener.prepare()
    ready.signal()
  }
  ready.wait()
  guard prepared else { return nil }
  listener.begin()
  return listener
}
#endif

func analyzeFile(_ path: String, _ locale: Locale) {
#if compiler(>=6.2)
  if #available(macOS 26.0, *) {
    Analyzer(locale, partials: false).file(path)
    return
  }
#endif
  fail("unavailable")
}

func listenerFor(_ locale: Locale) -> Listener? {
  guard let brain = chooseBrain(locale) else { return nil }
  switch brain {
  case .analyzer:
#if compiler(>=6.2)
    if #available(macOS 26.0, *) { return analyzerListener(locale) }
#endif
    return nil
  case .legacy:
    guard speechAllowed(), let recognizer = legacyRecognizer(locale) else { return nil }
    return Legacy(recognizer)
  }
}

#if compiler(>=6.2)
@available(macOS 26.0, *)
func modelState(_ locale: Locale) async -> String {
  let wanted = locale.identifier(.bcp47)
  let supported = await SpeechTranscriber.supportedLocales
  guard supported.contains(where: { $0.identifier(.bcp47) == wanted }) else { return "unsupported" }
  let installed = await SpeechTranscriber.installedLocales
  return installed.contains(where: { $0.identifier(.bcp47) == wanted }) ? "ready" : "missing"
}

@available(macOS 26.0, *)
func installModel(_ locale: Locale) async -> String {
  let transcriber = SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [], attributeOptions: [])
  guard let request = try? await AssetInventory.assetInstallationRequest(supporting: [transcriber]) else { return "ready" }
  do {
    try await request.downloadAndInstall()
    return "ready"
  } catch {
    return "missing"
  }
}

func modelWork(_ install: Bool) {
  guard #available(macOS 26.0, *) else { fail("unavailable") }
  Task.detached {
    let state = install ? await installModel(locale) : await modelState(locale)
    emit(["event": "model", "state": state])
    quit()
  }
  RunLoop.main.run()
}
#endif

if args.contains("--model-status") || args.contains("--install-model") {
#if compiler(>=6.2)
  modelWork(args.contains("--install-model"))
#else
  fail("unavailable")
#endif
}

if checkOnly {
  guard let brain = chooseBrain(locale) else { fail("unavailable") }
  emit(["event": "engine", "name": brain == .analyzer ? "analyzer" : "legacy"])
  quit()
}

if let path = filePath {
  guard let brain = chooseBrain(locale) else { fail("unavailable") }
  switch brain {
  case .analyzer:
    analyzeFile(path, locale)
  case .legacy:
    guard speechAllowed(), let recognizer = legacyRecognizer(locale) else { fail("denied") }
    legacyFile(recognizer, path)
  }
  RunLoop.main.run()
}

let engine = AVAudioEngine()
var recording: AVAudioFile?
var listener: Listener?

func startEngine() {
  let input = engine.inputNode
  let format = input.outputFormat(forBus: 0)
  guard format.sampleRate > 0 else { fail("no-input") }
  recording = recordPath.flatMap { try? AVAudioFile(forWriting: URL(fileURLWithPath: $0), settings: format.settings) }
  listener = live ? (listener ?? listenerFor(locale)) : nil
  input.installTap(onBus: 0, bufferSize: 4096, format: format) { buffer, _ in
    listener?.feed(buffer)
    try? recording?.write(from: buffer)
    guard let samples = buffer.floatChannelData?[0] else { return }
    let count = Int(buffer.frameLength)
    var sum: Float = 0
    for i in 0..<count { sum += samples[i] * samples[i] }
    emit(["event": "level", "v": min(1, Double((sum / Float(max(count, 1))).squareRoot()) * 6)])
  }
  engine.prepare()
  do { try engine.start() } catch { fail("no-input") }
  micOpen = true
  emit(["event": "ready", "live": listener != nil])
}

func finish() {
  if micOpen {
    engine.stop()
    engine.inputNode.removeTap(onBus: 0)
  }
  listener?.end()
  recording = nil
  if listener == nil { quit() }
  DispatchQueue.main.asyncAfter(deadline: .now() + 4) { quit() }
}

signal(SIGINT, SIG_IGN)
let interrupt = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
interrupt.setEventHandler { finish() }
interrupt.resume()
func openMic() {
  switch AVCaptureDevice.authorizationStatus(for: .audio) {
  case .authorized:
    startEngine()
  case .notDetermined:
    AVCaptureDevice.requestAccess(for: .audio) { granted in
      DispatchQueue.main.async {
        if granted {
          startEngine()
        } else {
          fail("denied")
        }
      }
    }
  default:
    fail("denied")
  }
}

if warm {
  listener = live ? listenerFor(locale) : nil
  emit(["event": "warm", "live": listener != nil])
  signal(SIGUSR1, SIG_IGN)
  let wake = DispatchSource.makeSignalSource(signal: SIGUSR1, queue: .main)
  wake.setEventHandler { openMic() }
  wake.resume()
} else {
  openMic()
}

RunLoop.main.run()
`;
