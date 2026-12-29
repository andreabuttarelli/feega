import { StepFailure, lastLines } from './step-failure';

export enum FailureClass {
  VendorAsset = 'vendor_asset',
  WasmBinding = 'wasm_binding',
  NativeBinary = 'native_binary',
  PeerConflict = 'peer_conflict',
  PackageManager = 'package_manager',
  Integrity = 'integrity',
  NodeVersion = 'node_version',
  Env = 'env',
  Memory = 'memory',
  Network = 'network',
  Config = 'config',
  FrameworkSync = 'framework_sync',
  DevServer = 'dev_server',
  Unknown = 'unknown'
}

type Row = { kind: FailureClass; signal: RegExp; hint: string };

export const FAILURES: Row[] = [
  { kind: FailureClass.VendorAsset, signal: /vendor\/[\w./-]+ is not served here/, hint: 'A tool the VM loads on demand is not hosted by Cloud yet.' },
  { kind: FailureClass.WasmBinding, signal: /binding-wasm32-wasi|Cannot find native binding/, hint: 'A dependency needs its WebAssembly build, and the VM could not get it.' },
  { kind: FailureClass.NativeBinary, signal: /Could not load the "\w+" module|node-gyp|prebuild-install|invalid ELF|\.node['"]/, hint: 'A dependency ships a native binary, and the browser VM cannot run it.' },
  { kind: FailureClass.PeerConflict, signal: /ERESOLVE/, hint: 'Two dependencies disagree on a version, and the retry did not settle it.' },
  { kind: FailureClass.PackageManager, signal: /EUNSUPPORTEDPROTOCOL|ERR_PNPM|workspace:|catalog:/, hint: 'The repo is built for pnpm, Yarn or Bun workspaces, and Cloud installs with npm.' },
  { kind: FailureClass.Integrity, signal: /EINTEGRITY/, hint: 'A package did not match its checksum, usually one the VM swaps for a WebAssembly build.' },
  { kind: FailureClass.NodeVersion, signal: /EBADENGINE|Unsupported engine|requires Node(\.js)? \S+/i, hint: 'The repo asks for a different Node version than the VM runs.' },
  { kind: FailureClass.Env, signal: /Missing\w* (publishable |secret |required )?(key|env)|DATABASE_URL|Invalid environment variables|MongoParseError|ECONNREFUSED \S+:(5432|27017|3306|6379)/i, hint: 'The app needs environment variables or a database, and Cloud has neither.' },
  { kind: FailureClass.Memory, signal: /out of memory|allocation failed|Maximum call stack/i, hint: 'The repo is too big for this browser tab.' },
  { kind: FailureClass.Network, signal: /Failed to fetch|CORS|ENOTFOUND|ETIMEDOUT|net::ERR/, hint: 'A dependency downloads something the browser blocks.' },
  { kind: FailureClass.Config, signal: /failed to load config/i, hint: 'The framework config could not be loaded in the VM.' },
  { kind: FailureClass.FrameworkSync, signal: /(svelte-kit sync|nuxi prepare) exited/, hint: 'The framework sync step before the dev server failed.' },
  { kind: FailureClass.DevServer, signal: /did not answer on port|Feega exited|(dev server|the app) exited/i, hint: 'The dev server stopped before it answered.' }
];

const UNKNOWN_HINT = 'The log below has the details.';
const BOOT_STEP = 'boot';

export const failureClassOf = (text: string) => FAILURES.find((row) => row.signal.test(text))?.kind ?? FailureClass.Unknown;

export function failureReportOf(error: Error, logTail: string) {
  const step = error instanceof StepFailure ? error.step : BOOT_STEP;
  const kind = failureClassOf(`${error.message}\n${logTail}`);
  const hint = FAILURES.find((row) => row.kind === kind)?.hint ?? UNKNOWN_HINT;
  const first = error.message.split('\n')[0];

  return { step, kind, hint, line: `${first}. ${hint}`, tail: lastLines(logTail) };
}
