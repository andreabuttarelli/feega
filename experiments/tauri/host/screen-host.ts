import { existsSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import { dirname, join } from 'node:path';
import { catalogAt } from '../../../cli/lib/scaffold/node-ports';
import { httpAccountComputers, openComputerSession } from '../../../desktop/src/main/account-computers';
import { httpAccountProjects } from '../../../desktop/src/main/account-projects';
import { sharedAccount } from '../../../desktop/src/main/account-session';
import { arrivalOf } from '../../../desktop/src/main/arrival';
import { cliEnv, DICTATION_APP_ENV } from '../../../desktop/src/main/cli-env';
import { runGit } from '../../../desktop/src/main/clone';
import { editorSource } from '../../../desktop/src/main/editor-recents';
import { agentNow } from '../../../desktop/src/main/new-project/agent-default';
import { agentChoices, moreAgents } from '../../../desktop/src/main/new-project/agent-link';
import { registerDesignRead } from '../../../desktop/src/main/new-project/design-read';
import { newProjectHost } from '../../../desktop/src/main/new-project/host';
import { shellUrlAllowed } from '../../../desktop/src/main/shell-links';
import type { settingsStore } from '../../../desktop/src/main/store';
import { Channel } from '../../../desktop/src/main/types';
import { CLOUD_BASE, cloudApi } from '../../../inspect/src/host/cloud-api';
import { openComputerLine, startChatOn } from '../../../inspect/src/host/peer/computer-link';
import { feegaHome } from '../../../inspect/src/host/feega-home';
import { hostFiles } from '../../../npx/src/host/files';
import { Order, type deskService } from './desk';
import { homeService, type Call, type Channels, type HomeOrder } from './screen';

const DOCUMENTS_ENV = 'FEEGA_DOCUMENTS';
const WEB_URL_ENV = 'FEEGA_WEB_URL';

const CHANNEL_METHODS: Partial<Record<Channel, string>> = {
  [Channel.AskAgent]: 'ask',
  [Channel.SignInAgent]: 'signInAgent',
  [Channel.HomeVoice]: 'voice',
  [Channel.NewProjectAgents]: 'agents',
  [Channel.NewProjectMake]: 'make',
  [Channel.NewProjectChange]: 'change',
  [Channel.NewProjectBuild]: 'build',
  [Channel.NewProjectCancel]: 'cancel',
  [Channel.DesignRead]: 'designRead',
  [Channel.DesignConnect]: 'designConnect'
};

const LINK_KEYS_FILE = 'computer-links.json';
const REPORTING = new Set(['make', 'change', 'build']);

export type ScreenDeps = { data: string; host: string; store: ReturnType<typeof settingsStore>; desk: () => ReturnType<typeof deskService>; hear: HomeDeps['hear']; send: (order: HomeOrder) => void };

export function screenHost({ data, host, store, desk, hear, send }: ScreenDeps) {
  const webUrl = process.env[WEB_URL_ENV] ?? CLOUD_BASE;
  const documents = process.env[DOCUMENTS_ENV] ?? join(homedir(), 'Documents');
  const open = (url: string) => send({ do: Order.External, target: url });
  const account = sharedAccount(data, { appUrl: webUrl, openBrowser: open, decrypt: () => '' }, feegaHome());
  const env = () => cliEnv(process.env, { editorPort: store.get().preferences.editorPort, cloud: store.get().preferences.cloud }, data);
  const channels: Channels = {};
  const agentHere = () => agentNow(store.get(), env());
  let reporting = '';
  let speaking = '';

  const screen = homeService({
    store,
    hear,
    desk: {
      open: (dir) => desk().open(dir),
      hear: (heard) => desk().hear(heard),
      projects: () => desk().projects(),
      spare: () => desk().spare(),
      placeHome: (draft) => desk().placeHome(draft),
      placeProject: (key, draft) => desk().placeProject(key, draft),
      placeFolder: (draft) => desk().placeFolder(draft),
      placeTake: (label) => desk().placeTake(label),
      takeChat: (label) => desk().takeChat(label),
      takeTab: (label) => desk().takeTab(label),
      forget: (dir) => desk().forget(dir)
    },
    account,
    cloudProjects: httpAccountProjects({ base: webUrl, token: account.token }),
    computers: httpAccountComputers({ base: webUrl, token: account.token, ownId: async () => (await hostFiles(feegaHome()).read())?.id ?? null }),
    openComputer: (id, project) => openComputerSession({ base: webUrl, token: account.token, hostId: id, ...(project && { project }) }),
    startChat: (ask) => startChatOn(ask, { base: webUrl, token: account.token, name: hostname(), keys: join(feegaHome(), LINK_KEYS_FILE) }),
    documents,
    web: webUrl,
    agent: agentHere,
    agents: () => ({ agents: agentChoices(), moreAgents: moreAgents() }),
    git: runGit,
    editors: editorSource({ platform: process.platform, env: process.env, home: homedir(), isFolder: existsSync }),
    send,
    arrival: (dir, root, lines) => arrivalOf({ dir, root, lines, agent: agentHere(), env: env(), now: Date.now(), stage: null }),
    channels
  });

  const handle = (channel: Channel, handler: (event: unknown, ...args: never[]) => unknown) => {
    const method = CHANNEL_METHODS[channel];
    if (method) {
      channels[method] = (...args: never[]) => handler(null, ...args);
    }
  };

  newProjectHost({
    preferred: agentHere,
    dictationApp: process.env[DICTATION_APP_ENV],
    sayVoice: (message) => screen.push(speaking, 'voice', message),
    env: env(),
    catalog: () => catalogAt(dirname(host)),
    open: screen.openNew,
    documents,
    reveal: screen.reveal,
    isOpen: (dir) => desk().projects().some((project) => project.dir === dir),
    handle,
    push: (message) => screen.push(reporting, 'new-project', message)
  });
  registerDesignRead(handle, { api: cloudApi({ base: webUrl, token: account.token }).figma, openExternal: (url) => void (shellUrlAllowed(url) && open(url)) });

  return {
    ...screen,
    call: (call: Call) => {
      if (REPORTING.has(call.method)) {
        reporting = call.label;
      }
      if (call.method === CHANNEL_METHODS[Channel.HomeVoice]) {
        speaking = call.label;
      }

      return screen.call(call);
    },
    home: {
      signedIn: screen.signedIn,
      userId: screen.userId,
      cloud: screen.cloud,
      arrive: screen.arrive,
      changed: screen.publish,
      openCloud: screen.openCloud,
      cancelSignIn: screen.cancelSignIn,
      signOut: screen.signOut,
      flush: screen.flush,
      clone: (repo: string) => void screen.cloneRepo(repo),
      computers: async () => {
        const found = await screen.loadComputers();

        return found.map(({ id, name, online }) => ({ id, name, online }));
      },
      openComputer: (id) =>
        openComputerLine(id, null, { base: webUrl, token: account.token, name: hostname(), keys: join(feegaHome(), LINK_KEYS_FILE) }),
      account: { email: () => account.email(), follow: (listener) => account.follow(listener) },
      data
    }
  };
}
