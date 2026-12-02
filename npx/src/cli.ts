import { access, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { chosenApp, type AppChoice, type Tree } from '../../inspect/src/host/app-root';
import { nodePlatform } from '../../inspect/src/host/node-platform';
import { terminalTip } from '../../inspect/src/host/skill-hint';
import { killOrphans } from '../../inspect/src/host/orphans';
import { inspectSession, memoOf } from '../../inspect/src/host/session';
import { Browser, Run, argsOf, usageOf } from './args';
import { cloudEnabled, cloudPorts } from '../../inspect/src/cloud-flag';
import { editorServer } from '../../inspect/src/host/editor-server';
import { editorWiring, hostModeOf } from './vm';
import { serveMcp } from './mcp/run';
import { connect } from './connect/run';
import { printReviewLink } from './review-link';
import { cloudUrlOf, execGit } from '../../inspect/src/host/review-link';
import { editorFor, editorRegistry } from '../../inspect/src/host/local-bridge/editors';
import { fileAccountStore } from '../../inspect/src/host/account';
import { shareHost } from '../../inspect/src/host/share/share-host';
import { cloudShare } from '../../inspect/src/host/share/share-port-factory';
import { cloudApiOf, relayUrlOf } from './cloud';
import { Device, terminalEditor, UsageKind, fileInstallStore, installOf, nodeUsageEnabled, usageSession } from '../../inspect/src/host/usage';
import { StartCause } from '../../inspect/src/host/dev-server';
import { settingsWith } from '../../inspect/src/settings';
import { pluginsRoot } from '../../packages/plugin-store/src/registry';
import { runPlugin, terminalIo } from './plugin-cli';
import { MIN_NODE_MAJOR, nodeSupported } from './node-version';
import { commandOf, fileInstallStore as fileCommandStore, offerGlobal, onPath } from './global-command';
import { askLine, installGlobal, interactive, openUrl } from './terminal';
import { runSignIn } from './sign-in-cli';

declare const FEEGA_VERSION: string;

async function noProject() {
  const usage = usageSession({
    identity: () => ({ ...installOf(fileInstallStore()), version: FEEGA_VERSION, editor: terminalEditor(process.env), os: process.platform, arch: process.arch, device: Device.Cli }),
    enabled: () => nodeUsageEnabled(process.env, settingsWith(() => undefined))
  });
  usage.begin();
  usage.track(UsageKind.NoProject, { error_class: StartCause.NoPackage });
  await usage.end();
}

const KEEP_RUNNING = -1;
const STOP_ON_STDIN_END = 'FEEGA_STOP_ON_STDIN_END';

const say = (line: string) => console.log(line);

const tree: Tree = {
  has: (path) => access(path).then(() => true, () => false),
  dirs: (path) => readdir(path, { withFileTypes: true }).then((all) => all.filter((e) => e.isDirectory()).map((e) => e.name), () => [])
};

async function askApp(apps: AppChoice[]): Promise<string | null> {
  if (!process.stdin.isTTY) {
    say(`feega: several apps here (${apps.map((a) => a.label).join(', ')}): run npx feega <dir>`);
    return null;
  }
  apps.forEach((app, i) => say(`  ${i + 1}) ${app.label}`));
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await prompt.question('feega: which app? (number) ')).trim();
  prompt.close();
  return apps.find((app, i) => answer === app.label || answer === String(i + 1))?.app ?? null;
}

async function sessionAt(cwd: string): Promise<Record<string, unknown> | null> {
  const editor = editorFor(editorRegistry().list(), { cwd });
  if (!editor) {
    return null;
  }

  const reply = await fetch(`http://127.0.0.1:${editor.port}/session`, { headers: { authorization: `Bearer ${editor.token}` } }).catch(() => null);
  return reply?.ok ? ((await reply.json()) as Record<string, unknown>) : null;
}

async function main(): Promise<number> {
  if (!nodeSupported(process.versions.node)) {
    say(`feega: Node ${MIN_NODE_MAJOR}+ is required (found ${process.versions.node})`);
    return 1;
  }
  const cloud = cloudEnabled({ setting: undefined, env: process.env });
  const args = argsOf(process.argv.slice(2), process.cwd());
  const commandStore = fileCommandStore();
  const command = commandOf(commandStore.read(), onPath(process.env.PATH));
  const offerCommand = () => offerGlobal({ interactive: interactive(), store: commandStore, ask: askLine, install: installGlobal, say });
  if (args.run === Run.Help) {
    say(usageOf(command));
    return 0;
  }
  if (args.run === Run.Version) {
    say(FEEGA_VERSION);
    return 0;
  }
  if (args.run === Run.Mcp) {
    await serveMcp({ cli: __filename, version: FEEGA_VERSION, cwd: process.cwd(), env: process.env, share: shareHost({ api: cloudApiOf(process.env, fileAccountStore()), relayUrl: relayUrlOf(process.env), send: fetch }) });
    return KEEP_RUNNING;
  }
  if (args.run === Run.Connect) {
    return (await connect(args.code, args.dir, process.env, say)) ? KEEP_RUNNING : 1;
  }
  if (args.run === Run.ReviewLink) {
    return printReviewLink({ mode: args.mode, cwd: args.dir, base: cloudUrlOf(process.env), git: execGit, session: () => sessionAt(args.dir), say });
  }
  if (args.run === Run.Plugin) {
    return runPlugin(terminalIo(pluginsRoot(), say), args.action, args.value);
  }
  if (args.run === Run.Error) {
    say(`feega: ${args.reason}\n\n${usageOf(command)}`);
    return 1;
  }
  if (args.run === Run.SignIn) {
    await offerCommand();
    const abort = new AbortController();
    process.once('SIGINT', () => abort.abort());
    return runSignIn({ say, openBrowser: openUrl, store: fileAccountStore(), signal: abort.signal, mode: args.mode, appUrl: process.env.FEEGA_APP_URL });
  }
  await offerCommand();

  const root = args.url ? args.dir : await chosenApp(args.dir, args.dir, tree, askApp);
  if (!root) {
    await noProject();
    say(`feega: no web app (package.json) in ${args.dir}`);
    return 1;
  }

  const wiring = editorWiring(hostModeOf(process.env));
  const editor = await editorServer(join(__dirname, 'webview'), args.port, wiring.origin);
  const transport = wiring.transport(editor.transport);
  const account = fileAccountStore();
  const ports = cloudPorts(cloud, () => cloudShare({ api: cloudApiOf(process.env, account), relayUrl: relayUrlOf(process.env), send: fetch, editorUrl: async () => editor.url }));
  const host = wiring.platform(nodePlatform({ root, launcher: join(__dirname, 'launcher'), version: FEEGA_VERSION, transport, print: say, account, ...ports, plugins: { root: pluginsRoot(), dev: () => args.devPlugins ?? [] } }));
  const platform = args.url ? { ...host, chooseApp: (apps: string[]) => askApp(apps.map((app) => ({ label: app || '.', app }))) } : host;
  await killOrphans(memoOf(platform));
  const session = inspectSession(platform, root);

  const stop = async () => {
    await session.stop();
    await editor.close();
    process.exit(0);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  if (process.env[STOP_ON_STDIN_END]) {
    process.stdin.once('end', stop).resume();
  }

  say(`feega: editing ${root}`);
  say(args.url ? `feega: attaching to ${args.url}` : 'feega: starting its dev server…');
  const started = await (args.url ? session.attachUrl(args.url) : session.start());
  if ('refused' in started && started.attachRefused) {
    await session.stop();
    await editor.close();
    return 1;
  }
  if ('refused' in started) {
    say(`feega: ${started.refused}`);
  } else {
    say(started.attached ? `feega: attached to a dev server Feega did not start (${started.command}); app on ${started.url}` : `feega: started the dev server (${started.command}); app on ${started.url}`);
    say(`feega: preview of ${started.upstream} on ${started.url}`);
  }
  say(`feega: editor ready on ${editor.url}  (Ctrl+C to stop)`);
  const tip = await terminalTip({ platform, roots: [root, args.dir], interactive: Boolean(process.stdout.isTTY) && !process.env.CI });
  if (tip) {
    say(tip);
  }
  if (args.browser === Browser.Open) {
    await platform.openExternal(editor.url);
  }
  return KEEP_RUNNING;
}

main().then(
  (code) => code !== KEEP_RUNNING && process.exit(code),
  (error: Error) => {
    say(`feega: ${error.message}`);
    process.exit(1);
  }
);
