import { resolve } from 'node:path';
import { Mint } from '../../packages/share-protocol/src/operator';
import { isSid } from '../../packages/share-protocol/src/sid';
import { urlOf } from '../../inspect/src/host/attach-url';
import { LinkMode } from '../../inspect/src/host/review-link';
import { NPX_COMMAND } from './global-command';
import { PLUGIN_COMMAND, PluginAction, pluginArgsOf } from './plugin-args';
import type { Change } from '../../inspect/src/host/wake/settings';
import { SignalKind } from '../../inspect/src/host/signals/signal';
import { Entry } from './project-choice';
import { SCORE_URL_HINT, scoreUrlOf } from './score/url';
import { LayoutChoice } from '../../inspect/src/settings';

export enum Run {
  Editor = 'editor',
  Help = 'help',
  Version = 'version',
  Mcp = 'mcp',
  Plugin = 'plugin',
  Connect = 'connect',
  SignIn = 'sign-in',
  ReviewLink = 'review-link',
  KeysSend = 'keys-send',
  DeviceId = 'device-id',
  PrComment = 'pr-comment',
  Check = 'check',
  Score = 'score',
  Host = 'host',
  Relay = 'relay',
  Wake = 'wake',
  WakeSettings = 'wake-settings',
  Error = 'error'
}

export const opensBrowser = (browser: Browser, interactive: boolean): boolean => browser === Browser.Open && interactive;

export enum Schedule {
  Now = 'now',
  Install = 'install',
  Uninstall = 'uninstall'
}

export enum HostCommand {
  Run = 'run',
  Install = 'install',
  Uninstall = 'uninstall',
  Revoke = 'revoke',
  Status = 'status',
  Pair = 'pair'
}

export enum RelayCommand {
  Key = 'key',
  Token = 'token'
}

export enum Output {
  Table = 'table',
  Json = 'json'
}

export enum SignInMode {
  Browser = 'browser',
  Device = 'device'
}

export enum Browser {
  Open = 'open',
  Stay = 'stay'
}

export type Args =
  | { run: Run.Editor; dir: string; explicitDir: boolean; port: number; browser: Browser; entry?: Entry; url?: string; layout?: LayoutChoice; devPlugins?: string[]; waits?: true }
  | { run: Run.Help }
  | { run: Run.Version }
  | { run: Run.Mcp }
  | { run: Run.DeviceId }
  | { run: Run.Check; url: string; routes: string[]; out: string }
  | { run: Run.Score; url: string; output: Output; out: string }
  | { run: Run.Relay; command: RelayCommand.Key }
  | { run: Run.Relay; command: RelayCommand.Token; kind: Mint; sid?: string; role?: 'editor' | 'viewer'; name?: string; ttlS?: number; relay?: string; hostKey?: string }
  | { run: Run.Host; command: HostCommand; roots: string[]; web?: string; relay?: string; name?: string; allowUnsealed?: true }
  | { run: Run.Wake; dir: string; schedule: Schedule }
  | { run: Run.WakeSettings; dir: string; edit: Change | null }
  | { run: Run.PrComment; file: string; repo?: string; pr?: number }
  | { run: Run.SignIn; mode: SignInMode }
  | { run: Run.Connect; code: string; dir: string }
  | { run: Run.ReviewLink; mode: LinkMode; dir: string }
  | { run: Run.KeysSend; code: string; include: string[]; dir: string }
  | { run: Run.Plugin; action: Exclude<PluginAction, PluginAction.Dev>; value: string }
  | { run: Run.Error; reason: string };

const EDITOR_USAGE = `Usage: npx feega [dir] [--open | --dashboard] [--url <address>] [--port N] [--no-open] [--layout=chat]

Opens the Feega editor on the web app in [dir] (default: this folder):
starts its dev server, then a design panel in your browser. Edits are
written to your source files.

When a terminal finds a project and no [dir] is given, it asks whether to
open the project or the Feega dashboard. [dir], --open and --yes skip the
question; so does a run without a terminal.

  --open       open the project without asking (also --yes, -y)
  --dashboard  open the Feega dashboard without asking
  --url <addr> attach to a dev server that already runs (never starts
               or stops it), e.g. --url http://localhost:5173
  --port N     port of the editor (default: a free one)
  --no-open    do not open the browser
  --layout=chat  the experimental chat layout: who is working where,
               one chat with Feega, the live page (classic is the default)
  --help       this text
  --version    the version`;

const PLUGIN_USAGE = `

Usage: npx feega plugin add <github:owner/repo[@tag] | npm-name[@version]>
       npx feega plugin remove <id>
       npx feega plugin list
       npx feega plugin dev <folder> [dir] [options]

Installs, removes and lists third-party plugins (kept in ~/.feega/plugins),
or opens the editor with a plugin folder you are developing, reloaded on change.
Plugins are not reviewed by Feega: add shows what one may do and asks first.`;

const MCP_USAGE = `

Usage: npx feega mcp

Serves Feega to a coding agent over MCP on stdio: the element selected
and the changes made in the running editor, and Feega Cloud sharing and
comments. Cloud needs npx feega sign-in once, or FEEGA_API_KEY.`;

const CONNECT_USAGE = `

Usage: npx feega connect <code>

Joins a Feega Cloud session from this computer, so your own coding agent
works on it: clones the repo (or uses this folder when it is the same repo
and branch), then keeps files in sync both ways. Edits from the agent show
live in the browser; the Cloud selection answers feega_context selection over MCP.`;

const REVIEW_USAGE = `

Usage: npx feega review-link [--live]

Prints a link that opens this branch in Feega Cloud on any device. When
the branch is not pushed, prints the git push to run first (never pushes).
--live links the Feega Cloud room this folder joined with npx feega connect.`;

const KEYS_USAGE = `

Usage: npx feega keys send --code <code> [--include <NAME>]...

Sends the keys a Feega Cloud site needs from the .env files of this folder,
so you never paste them. The code comes from the keys dialog in Feega, works
for that one project for ten minutes, and only sends from a folder whose git
remote is that project. It shows names, never values. Public keys go; secret
keys stay unless you name them with --include. Needs npx feega sign-in once.`;

const SIGN_IN_USAGE = `

Usage: npx feega sign-in [--device]

Signs this computer in to Feega: opens your browser, then stores the
session in ~/.config/feega/session.json, readable only by you.
--device prints a short code to type at the sign-in page instead, for
when the browser cannot reach this computer. It is also what sign-in
falls back to when the browser does not answer in time.`;

const DEVICE_ID_USAGE = `

Usage: npx feega device-id

Prints the anonymous id of this computer that usage statistics carry: a
salted hash, the same in the extension, npx feega and the desktop app.
Give it to whoever keeps the internal devices list, so your own use is
left out of the numbers.`;

const WAKE_USAGE = `

Usage: npx feega wake [dir] [--install | --uninstall]
       npx feega wake [dir] [--status] [--pause 1h|tomorrow|resume] [--resume] [--off | --on]
                            [--budget N] [--tokens N] [--auto-open | --no-auto-open] [--data | --no-data] [--skip <signal>] [--unskip <signal>]

Checks the project for something that needs work, quietly. When nothing
changed since the last check it exits at once: no dev server, no agent.
Otherwise it runs the agent whose role fits, on your own agent
subscription, in a page variant, and leaves a proposal in the Proposals
inbox. Your files and your branch are never touched. Needs the editor
to have opened this project once.

--install registers one background job for this user that runs the check
every 30 minutes and when the git history moves (macOS LaunchAgent, Linux
systemd user timer, Windows scheduled task). Installing again replaces it.
--uninstall removes it and every file it wrote. Nothing is installed unless
you run --install.

The settings live in .feega/signals/wake.json on this computer. --status
shows them, with why waiting requests were held. By default wakeups are on,
limited to 3 runs a day and 200000 tokens a run. --pause stops runs for an
hour or until tomorrow, --budget sets the runs a day, --tokens the tokens a run (both are yours to
change; 3 and 200000 are only where they start), --auto-open opens Feega
when a proposal is ready instead of only notifying, --data turns on the
data agent (off by default), --skip never runs a
kind of signal (new-commits, idle-session, broken-flow, ...).`;

const RELAY_USAGE = `

Usage: npx feega relay key
       npx feega relay token --host [--sid <host id>]
       npx feega relay token --client --sid <host id> --relay <wss://address> [--role editor|viewer] [--name <name>] [--ttl <seconds>]

For a relay you run yourself, with no Feega account. The relay trusts
tokens signed with one key, FEEGA_RELAY_SIGNING_KEY.

  key            make that key, keep it in ~/.feega/relay-key and print it
  token --host   a host token for a host id (a new id when none is given)
  token --client a link that signs one person in to that host's page`;

const HOST_USAGE = `

Usage: npx feega host [--root <dir>]... [--name <name>] [--relay <wss://address>]
       npx feega host install | uninstall | status | revoke

Runs this computer as an always-on Feega host: your team opens it from
oh.feega.app in any browser, while the dev server and the agents run here.
Needs only Node. The first run signs you in, prints a pairing code and waits
until you confirm it on the Hosts page. Remote access stays off until you
tick it there. The key that proves this computer lives in ~/.feega, readable
only by you.

  --root <dir>   a project folder to serve (repeat for several)
  --name <name>  the name on the Hosts page (default: this computer)
  --relay <addr> a relay you run yourself, e.g. wss://my.relay:8443/host
  --allow-unsealed  also serve clients that do not encrypt the editing
                 conversation end to end (by default only sealed clients get in)
  install        start the host at login and keep it running (macOS
                 LaunchAgent, Linux systemd user service)
  uninstall      remove that service
  status         show this host and whether it is paired
  revoke         revoke this host in your account and delete its key`;

const PR_COMMENT_USAGE = `

Usage: npx feega pr-comment <report.json> [--repo owner/name] [--pr N]

Posts the design problems of a report as one comment on a pull request,
and updates that comment on the next run. Needs the GitHub CLI (gh) with
GH_TOKEN. In a pull_request workflow the repository and number are read
from the environment.`;

const CHECK_USAGE = `

Usage: npx feega check --url <address> [--routes /,/pricing] [--out report.json]

Opens each route at desktop and phone size in a headless browser and writes
the design problems as a report for pr-comment. Without --routes it checks
the home page and the links found on it. Needs playwright in your project:
npm i -D playwright && npx playwright install chromium`;

const SCORE_USAGE = `

Usage: npx feega score <address> [--json] [--out dir]

Scores the design of a public page from 0 to 100: opens it at desktop
(1440px) and phone (390px) size, measures type, colour, spacing, layout,
copy and AI-slop tells, and saves a screenshot of each size in [dir]
(default: feega-score). --json prints the full result for a coding agent.
Needs Node and a browser: it installs Playwright for itself on first use.`;

export const usageOf = (command: string = NPX_COMMAND): string => (EDITOR_USAGE + PLUGIN_USAGE + MCP_USAGE + CONNECT_USAGE + REVIEW_USAGE + KEYS_USAGE + SIGN_IN_USAGE + DEVICE_ID_USAGE + HOST_USAGE + RELAY_USAGE + WAKE_USAGE + PR_COMMENT_USAGE + CHECK_USAGE + SCORE_USAGE).replaceAll(NPX_COMMAND, command);

const MCP_COMMAND = 'mcp';
const DEVICE_ID_COMMAND = 'device-id';
const SIGN_IN_COMMAND = 'sign-in';
const CONNECT_COMMAND = 'connect';
const REVIEW_COMMAND = 'review-link';
const KEYS_COMMAND = 'keys';
const KEYS_SEND = 'send';
const CODE_FLAG = '--code';
const INCLUDE_FLAG = '--include';
const NO_KEYS_CODE = 'keys send needs --code, shown by the keys dialog in Feega';
const PR_COMMENT_COMMAND = 'pr-comment';
const CHECK_COMMAND = 'check';
const SCORE_COMMAND = 'score';
const LAYOUT_FLAG = '--layout';
export const WAIT_FOLDER_FLAG = '--wait-folder';
const IMPORT_COMMAND = 'import';
const IMPORT_GONE = 'the Figma Sites import is gone. To bring Figma colours, text styles and shadows, use Import from Figma in the Tokens tab.';
const WAKE_COMMAND = 'wake';
const HOST_COMMAND = 'host';
const PAIR_COMMAND = 'pair';
const SEAL_FLAG = '--allow-unsealed';
const RELAY_COMMAND = 'relay';
const TOKEN_KINDS: Record<string, Mint> = { '--host': Mint.Host, '--client': Mint.Client };
const RELAY_VALUE_FLAGS = ['--sid', '--relay', '--role', '--name', '--ttl', '--host-key'];
const CLIENT_ROLES = ['editor', 'viewer'];
const HOST_COMMANDS: Record<string, HostCommand> = { install: HostCommand.Install, uninstall: HostCommand.Uninstall, revoke: HostCommand.Revoke, status: HostCommand.Status };
const HOST_VALUE_FLAGS = ['--root', '--name', '--relay', '--web'];
const WEBSOCKET_ADDRESS = /^wss?:\/\/\S+$/;
const SCHEDULE_FLAGS: Record<string, Schedule> = { '--install': Schedule.Install, '--uninstall': Schedule.Uninstall };
const JSON_FLAG = '--json';
const OUT_FLAG = '--out';
const DEFAULT_SHOTS = 'feega-score';
const DEFAULT_REPORT = 'report.json';
const NO_REPORT = 'pr-comment needs the report file';
const LIVE_FLAG = '--live';
const DEVICE_FLAG = '--device';
const ENTRY_FLAGS: Record<string, Entry> = { '--open': Entry.Project, '--yes': Entry.Project, '-y': Entry.Project, '--dashboard': Entry.Dashboard };
const NO_CODE = 'connect needs the code shown by Feega Cloud';

const FLAGS: Record<string, Run.Help | Run.Version | Run.DeviceId> = { '--help': Run.Help, '-h': Run.Help, '--version': Run.Version, '-v': Run.Version, '--device-id': Run.DeviceId };

export const INFO_FLAGS = Object.keys(FLAGS);

function pluginRun(argv: string[], cwd: string): Args {
  const parsed = pluginArgsOf(argv);
  if ('error' in parsed) {
    return { run: Run.Error, reason: parsed.error };
  }
  if (parsed.action !== PluginAction.Dev) {
    return { run: Run.Plugin, action: parsed.action, value: parsed.value };
  }
  const editor = argsOf(parsed.rest, cwd);
  return editor.run === Run.Editor ? { ...editor, devPlugins: [resolve(cwd, parsed.value)] } : editor;
}

function signInRun(flags: string[]): Args {
  const unknown = flags.find((flag) => flag !== DEVICE_FLAG);
  if (unknown) {
    return { run: Run.Error, reason: `unknown option ${unknown}` };
  }

  return { run: Run.SignIn, mode: flags.length ? SignInMode.Device : SignInMode.Browser };
}

function reviewRun(flags: string[], cwd: string): Args {
  const unknown = flags.find((flag) => flag !== LIVE_FLAG);
  if (unknown) {
    return { run: Run.Error, reason: `unknown option ${unknown}` };
  }

  return { run: Run.ReviewLink, mode: flags.length ? LinkMode.Live : LinkMode.Branch, dir: cwd };
}

function keysRun(rest: string[], cwd: string): Args {
  const [command, ...flags] = rest;
  if (command !== KEYS_SEND) {
    return { run: Run.Error, reason: 'keys needs a command: send' };
  }

  let code: string | undefined;
  const include: string[] = [];
  for (let i = 0; i < flags.length; i += 2) {
    const value = flags[i + 1];
    if (flags[i] === CODE_FLAG) {
      code = value;
      continue;
    }
    if (flags[i] !== INCLUDE_FLAG) {
      return { run: Run.Error, reason: `unknown option ${flags[i]}` };
    }
    if (!value) {
      return { run: Run.Error, reason: `${INCLUDE_FLAG} needs a key name` };
    }
    include.push(value);
  }

  return code ? { run: Run.KeysSend, code, include, dir: cwd } : { run: Run.Error, reason: NO_KEYS_CODE };
}

function prCommentRun(rest: string[], cwd: string): Args {
  const [file, ...flags] = rest;
  if (!file) {
    return { run: Run.Error, reason: NO_REPORT };
  }
  const found: { repo?: string; pr?: number } = {};
  for (let i = 0; i < flags.length; i += 2) {
    if (flags[i] === '--repo' && flags[i + 1]) {
      found.repo = flags[i + 1];
    } else if (flags[i] === '--pr' && Number.isInteger(Number(flags[i + 1]))) {
      found.pr = Number(flags[i + 1]);
    } else {
      return { run: Run.Error, reason: `unknown or invalid option ${flags[i]}` };
    }
  }

  return { run: Run.PrComment, file: resolve(cwd, file), ...found };
}

function checkRun(flags: string[], cwd: string): Args {
  const found: { url?: string; routes: string[]; out: string } = { routes: [], out: resolve(cwd, DEFAULT_REPORT) };
  for (let i = 0; i < flags.length; i += 2) {
    const value = flags[i + 1];
    if (flags[i] === '--url' && value) {
      found.url = urlOf(value) ?? undefined;
    } else if (flags[i] === '--routes' && value) {
      found.routes = value.split(',').filter(Boolean);
    } else if (flags[i] === '--out' && value) {
      found.out = resolve(cwd, value);
    } else {
      return { run: Run.Error, reason: `unknown or invalid option ${flags[i]}` };
    }
  }
  if (!found.url) {
    return { run: Run.Error, reason: 'check needs --url, a web address like http://localhost:5173' };
  }

  return { run: Run.Check, url: found.url, routes: found.routes, out: found.out };
}

function scoreRun(rest: string[], cwd: string): Args {
  let output = Output.Table;
  let out = resolve(cwd, DEFAULT_SHOTS);
  let address: string | undefined;

  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === JSON_FLAG) {
      output = Output.Json;
    } else if (rest[i] === OUT_FLAG && rest[i + 1]) {
      out = resolve(cwd, rest[++i]);
    } else if (rest[i].startsWith('-')) {
      return { run: Run.Error, reason: `unknown or invalid option ${rest[i]}` };
    } else {
      address = rest[i];
    }
  }

  const url = scoreUrlOf(address ?? '');
  if (!url) {
    return { run: Run.Error, reason: SCORE_URL_HINT };
  }

  return { run: Run.Score, url, output, out };
}

const VALUE_FLAGS: Record<string, (value: string) => Change | null> = {
  '--pause': (value) => (value in PAUSES ? { pause: value as Change['pause'] } : null),
  '--budget': (value) => (/^\d+$/.test(value) ? { budget: Number(value) } : null),
  '--tokens': (value) => (/^[1-9]\d*$/.test(value) ? { tokens: Number(value) } : null),
  '--skip': (value) => (KINDS.has(value) ? { skip: value as SignalKind } : null),
  '--unskip': (value) => (KINDS.has(value) ? { unskip: value as SignalKind } : null)
};

const PAUSES: Record<string, true> = { '1h': true, tomorrow: true, resume: true };

const KINDS = new Set<string>(Object.values(SignalKind));

const PLAIN_FLAGS: Record<string, Change> = { '--resume': { pause: 'resume' }, '--off': { enabled: false }, '--on': { enabled: true }, '--auto-open': { autoOpen: true }, '--no-auto-open': { autoOpen: false }, '--data': { data: true }, '--no-data': { data: false } };

function hostRun(rest: string[], cwd: string): Args {
  const [first, ...flags] = rest;
  const command = first && !first.startsWith('-') ? HOST_COMMANDS[first] : HostCommand.Run;
  if (!command) {
    return { run: Run.Error, reason: `unknown host command ${first}` };
  }

  const listed = command === HostCommand.Run && first && first.startsWith('-') ? rest : flags;
  const options = listed.filter((flag) => flag !== SEAL_FLAG);
  const found: { roots: string[]; web?: string; relay?: string; name?: string } = { roots: [] };
  for (let i = 0; i < options.length; i += 2) {
    const flag = options[i];
    const value = options[i + 1];
    if (!HOST_VALUE_FLAGS.includes(flag) || !value) {
      return { run: Run.Error, reason: `unknown or invalid option ${flag}` };
    }
    if (flag === '--root') {
      found.roots.push(resolve(cwd, value));
    } else if (flag === '--name') {
      found.name = value;
    } else if (flag === '--web') {
      found.web = value;
    } else if (!WEBSOCKET_ADDRESS.test(value)) {
      return { run: Run.Error, reason: '--relay must be a ws:// or wss:// address' };
    } else {
      found.relay = value;
    }
  }

  return { run: Run.Host, command, roots: found.roots, web: found.web, relay: found.relay, name: found.name, allowUnsealed: listed.includes(SEAL_FLAG) ? true : undefined };
}

function pairRun(rest: string[], cwd: string): Args {
  const parsed = hostRun(rest, cwd);
  if (parsed.run !== Run.Host) {
    return parsed;
  }
  if (parsed.command !== HostCommand.Run) {
    return { run: Run.Error, reason: 'pair takes no subcommand. Run npx feega pair in your project.' };
  }

  return { ...parsed, command: HostCommand.Pair, roots: parsed.roots.length ? parsed.roots : [cwd] };
}

function relayRun(rest: string[]): Args {
  const [word, ...flags] = rest;
  if (word === RelayCommand.Key && flags.length === 0) {
    return { run: Run.Relay, command: RelayCommand.Key };
  }
  if (word !== RelayCommand.Token) {
    return { run: Run.Error, reason: 'relay needs key or token' };
  }

  const kinds = flags.filter((flag) => flag in TOKEN_KINDS);
  const rest2 = flags.filter((flag) => !(flag in TOKEN_KINDS));
  if (kinds.length !== 1) {
    return { run: Run.Error, reason: 'relay token needs --host or --client' };
  }

  const found: Record<string, string> = {};
  for (let i = 0; i < rest2.length; i += 2) {
    if (!RELAY_VALUE_FLAGS.includes(rest2[i]) || !rest2[i + 1]) {
      return { run: Run.Error, reason: `unknown or invalid option ${rest2[i]}` };
    }
    found[rest2[i].slice(2)] = rest2[i + 1];
  }

  const ttlS = found.ttl === undefined ? undefined : Number(found.ttl);
  if (found.sid !== undefined && !isSid(found.sid)) {
    return { run: Run.Error, reason: '--sid is the 10 character id of a host' };
  }
  if (found.role !== undefined && !CLIENT_ROLES.includes(found.role)) {
    return { run: Run.Error, reason: '--role is editor or viewer' };
  }
  if (ttlS !== undefined && !(Number.isInteger(ttlS) && ttlS > 0)) {
    return { run: Run.Error, reason: '--ttl is a number of seconds' };
  }
  if (found.relay !== undefined && !WEBSOCKET_ADDRESS.test(found.relay)) {
    return { run: Run.Error, reason: '--relay must be a ws:// or wss:// address' };
  }

  return { run: Run.Relay, command: RelayCommand.Token, kind: TOKEN_KINDS[kinds[0]], sid: found.sid, role: found.role as 'editor' | 'viewer' | undefined, name: found.name, ttlS, relay: found.relay, hostKey: found['host-key'] };
}

function wakeRun(rest: string[], cwd: string): Args {
  let schedule = Schedule.Now;
  let edit: Change = {};
  let settings = false;
  let dir = '';

  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (SCHEDULE_FLAGS[arg]) {
      schedule = SCHEDULE_FLAGS[arg];
    } else if (arg === '--status') {
      settings = true;
    } else if (PLAIN_FLAGS[arg]) {
      settings = true;
      edit = { ...edit, ...PLAIN_FLAGS[arg] };
    } else if (VALUE_FLAGS[arg]) {
      const found = VALUE_FLAGS[arg](rest[++i] ?? '');
      if (!found) {
        return { run: Run.Error, reason: `${arg} needs a valid value` };
      }
      settings = true;
      edit = { ...edit, ...found };
    } else if (arg.startsWith('-')) {
      return { run: Run.Error, reason: `unknown option ${arg}` };
    } else {
      dir = arg;
    }
  }

  return settings ? { run: Run.WakeSettings, dir: resolve(cwd, dir), edit: Object.keys(edit).length ? edit : null } : { run: Run.Wake, dir: resolve(cwd, dir), schedule };
}

export function argsOf(argv: string[], cwd: string): Args {
  let dir = cwd;
  let explicitDir = false;
  let port = 0;
  let browser = Browser.Open;
  let url: string | undefined;
  let entry: Entry | undefined;
  let layout: LayoutChoice | undefined;
  let waits = false;
  const rest = [...argv];

  if (rest[0] === MCP_COMMAND) {
    return { run: Run.Mcp };
  }

  if (rest[0] === DEVICE_ID_COMMAND) {
    return { run: Run.DeviceId };
  }

  if (rest[0] === SIGN_IN_COMMAND) {
    return signInRun(rest.slice(1));
  }

  if (rest[0] === CONNECT_COMMAND) {
    return rest[1] ? { run: Run.Connect, code: rest[1], dir: cwd } : { run: Run.Error, reason: NO_CODE };
  }

  if (rest[0] === REVIEW_COMMAND) {
    return reviewRun(rest.slice(1), cwd);
  }

  if (rest[0] === KEYS_COMMAND) {
    return keysRun(rest.slice(1), cwd);
  }

  if (rest[0] === PR_COMMENT_COMMAND) {
    return prCommentRun(rest.slice(1), cwd);
  }

  if (rest[0] === CHECK_COMMAND) {
    return checkRun(rest.slice(1), cwd);
  }

  if (rest[0] === HOST_COMMAND) {
    return hostRun(rest.slice(1), cwd);
  }

  if (rest[0] === PAIR_COMMAND) {
    return pairRun(rest.slice(1), cwd);
  }

  if (rest[0] === RELAY_COMMAND) {
    return relayRun(rest.slice(1));
  }

  if (rest[0] === WAKE_COMMAND) {
    return wakeRun(rest.slice(1), cwd);
  }

  if (rest[0] === SCORE_COMMAND) {
    return scoreRun(rest.slice(1), cwd);
  }

  if (rest[0] === IMPORT_COMMAND) {
    return { run: Run.Error, reason: IMPORT_GONE };
  }

  if (rest[0] === PLUGIN_COMMAND) {
    return pluginRun(rest.slice(1), cwd);
  }

  while (rest.length) {
    const arg = rest.shift()!;
    if (FLAGS[arg]) {
      return { run: FLAGS[arg] } as Args;
    }
    if (ENTRY_FLAGS[arg]) {
      entry = ENTRY_FLAGS[arg];
      continue;
    }
    if (arg === WAIT_FOLDER_FLAG) {
      waits = true;
      continue;
    }
    if (arg === '--no-open') {
      browser = Browser.Stay;
      continue;
    }
    if (arg === '--port' || arg.startsWith('--port=')) {
      port = Number(arg === '--port' ? rest.shift() : arg.slice('--port='.length));
      if (!Number.isInteger(port)) {
        return { run: Run.Error, reason: 'the port must be a number' };
      }
      continue;
    }
    if (arg === '--url' || arg.startsWith('--url=')) {
      const found = urlOf((arg === '--url' ? rest.shift() : arg.slice('--url='.length)) ?? '');
      if (!found) {
        return { run: Run.Error, reason: 'the --url must be a web address like http://localhost:5173' };
      }
      url = found;
      continue;
    }
    if (arg === LAYOUT_FLAG || arg.startsWith(`${LAYOUT_FLAG}=`)) {
      const choice = (arg === LAYOUT_FLAG ? rest.shift() : arg.slice(LAYOUT_FLAG.length + 1)) as LayoutChoice;
      if (!Object.values(LayoutChoice).includes(choice)) {
        return { run: Run.Error, reason: `the layout must be one of ${Object.values(LayoutChoice).join(', ')}` };
      }
      layout = choice;
      continue;
    }
    if (arg.startsWith('-')) {
      return { run: Run.Error, reason: `unknown option ${arg}` };
    }
    dir = resolve(cwd, arg);
    explicitDir = true;
  }
  const chosen = entry ?? (explicitDir ? Entry.Project : undefined);

  return { run: Run.Editor, dir, explicitDir, port, browser, ...(chosen && { entry: chosen }), ...(url && { url }), ...(layout && { layout }), ...(waits && { waits }) };
}
