import { access, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { ViewMessage } from '../../messages';
import { feegaHome } from '../feega-home';
import { packModelOf } from './blood-stt';
import type { LiveTakes } from './capture';
import { cloudOf, cloudProviderOf } from './cloud';
import { dictation } from './dictation';
import { machinePort, macTranscribe, macWorks } from './dictation-macos';
import { Engine, enginesFor, transcribeIn } from './engine-order';
import { leased, leasedWarm, micLease } from './mic-lease';
import { recognizerOf } from './recognizer';
import { rememberedCheck } from './remembered';
import type { SpeechPack } from './speech-packs';
import { streamerOf } from './streamer';
import { machineLocales } from './system-locales';
import { machineBinding, machineBlood, machineSetup, machineSpawn, machineWarm, pcmOfRecording, recordingExtOf } from './voice-machine';
import { partialOf, transcriberOf, type WhisperPort } from './whisper';

const STREAM_EVERY_MS = 400;
const APPLE_RETRY_MS = 30_000;
const WARM_UP_SAMPLES = 16_000;
const SAMPLES_PER_MS = 16;

type VoiceEngineDeps = { dir: string; app?: string; post: (message: ViewMessage) => void };

export function voiceEngine({ dir, app, post }: VoiceEngineDeps) {
  const dictationPort = machinePort(dir, app);
  const locales = machineLocales();
  const [speechLocale] = locales;
  const appleWorks = rememberedCheck(() => macWorks(dictationPort, speechLocale), () => Date.now(), APPLE_RETRY_MS);
  const whisperPort: WhisperPort = { home: feegaHome(), env: process.env, exists: (path) => access(path).then(() => true, () => false), list: (dir) => readdir(dir).catch(() => []), exec: (command, args) => dictationPort.exec(command, args), read: (path) => readFile(path, 'utf8'), remove: (path) => rm(path, { force: true }) };
  const liveTakes: LiveTakes = new Map();
  const readPcm = (audio: string) => pcmOfRecording(dictationPort, liveTakes, audio);
  let onMissingPack: (pack: SpeechPack) => void = () => undefined;
  const blood = machineBlood(whisperPort, locales, (pack) => onMissingPack(pack));
  const bloodReady = async () => (blood ? blood.binding.ready() : false);
  const binding = machineBinding(whisperPort);
  const recognizer = recognizerOf({ binding, readPcm, cli: { transcribe: transcriberOf(whisperPort), partial: partialOf(whisperPort) } });
  const cloudProvider = cloudProviderOf(process.env);
  const engines = enginesFor({ platform: process.platform, cloud: cloudProvider !== null, blood: blood !== null });
  const appleTranscribe = macTranscribe(dictationPort, speechLocale);
  const runners = {
    [Engine.Blood]: async (audio: string, context: { language?: string }) => {
      if (!blood || !(await blood.binding.ready())) {
        return null;
      }

      return blood.binding.transcribe(await readPcm(audio), context);
    },
    [Engine.Apple]: (audio: string, context: { language?: string }) => appleTranscribe(audio, context.language),
    [Engine.Cloud]: cloudProvider ? cloudOf({ provider: cloudProvider, readPcm, fetch }) : async () => null,
    [Engine.Whisper]: (audio: string, context: { language?: string }) => recognizer.transcribe(audio, context.language)
  };
  const transcribe = (audio: string) => transcribeIn(engines, runners, audio);
  const partial = async (audio: string, offsetMs: number) => {
    if (blood && (await blood.binding.ready())) {
      const pcm = await readPcm(audio);
      const heard = await blood.binding.partial(pcm.subarray(Math.min(pcm.length, offsetMs * SAMPLES_PER_MS))).catch(() => null);
      if (heard) {
        return heard;
      }
    }

    return recognizer.partial(audio, offsetMs);
  };
  const stream = streamerOf({ partial, every: (run) => { const timer = setInterval(run, STREAM_EVERY_MS); return () => clearInterval(timer); }, clock: () => Date.now() });
  const recordingPath = () => join(dictationPort.dir, `take-${Date.now()}.${recordingExtOf(dictationPort.platform)}`);
  const mic = micLease();
  const captureOf = leased(machineSpawn(dictationPort, whisperPort, liveTakes, speechLocale, bloodReady), mic);
  const warmSpawn = machineWarm(dictationPort, speechLocale, bloodReady);
  const warmOf = warmSpawn && leasedWarm(warmSpawn, mic);
  const voiceSetupNow = machineSetup(whisperPort, dictationPort, post, binding, appleWorks, blood?.setup);
  onMissingPack = (pack) => void voiceSetupNow.offerPack(packModelOf(pack));
  if (blood) {
    void blood.binding.ready().then((installed) => (installed ? blood.binding.warm() : undefined));
  } else {
    void binding.ready().then((installed) => (installed ? binding.transcribe(new Int16Array(WARM_UP_SAMPLES)) : undefined));
  }
  const voice = dictation({ readiness: voiceSetupNow.readiness, recordingPath, spawn: captureOf, transcribe, stream, post });

  return { port: dictationPort, speechLocale, bloodReady, setup: voiceSetupNow, recordingPath, captureOf, warmOf, transcribe, stream, voice };
}
