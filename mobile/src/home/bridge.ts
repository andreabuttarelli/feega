import { Reach, type AccountReach } from '../account';
import { Home, type ProjectRow } from '../projects';

export type HomeView = {
  recents: { dir: string; name: string; at: number; exists: boolean }[];
  open: { key: string; name: string }[];
  cloud: { id: string; name: string; cloneUrl: string | null }[];
  email: string | null;
  signingIn: boolean;
  documents: string;
  agent: string | null;
  agents: { id: string; label: string }[];
  moreAgents: { id: string; label: string; install: string }[];
};

export enum Call {
  State = 'state',
  Open = 'open',
  Forget = 'forget',
  SignIn = 'signIn',
  Cloud = 'cloud',
  Settings = 'settings'
}

export const SUPPORTED: readonly Call[] = [Call.State, Call.Open, Call.Forget, Call.SignIn, Call.Cloud, Call.Settings];

export type HomePorts = {
  view: () => HomeView;
  openProject: (id: string) => Promise<{ ok: true } | { ok: false; reason: string }>;
  signIn: () => void;
  openCloud: () => void;
  openSettings: () => void;
};

export type HomeRequest = { id: number; call: string; args: unknown[] };

export const homeViewOf = (rows: ProjectRow[], account: AccountReach): HomeView => ({
  recents: rows.map((row, index) => ({ dir: row.id, name: row.name, at: rows.length - index, exists: true })),
  open: [],
  cloud: rows.filter((row) => row.where === Home.Cloud).map((row) => ({ id: row.id, name: row.name, cloneUrl: null })),
  email: account.reach === Reach.Ok ? account.account.email : null,
  signingIn: false,
  documents: '',
  agent: null,
  agents: [],
  moreAgents: []
});

export async function answerHome({ call, args }: HomeRequest, ports: HomePorts): Promise<unknown> {
  switch (call) {
    case Call.State:
      return ports.view();
    case Call.Open:
      return ports.openProject(String(args[0]));
    case Call.SignIn:
      return ports.signIn();
    case Call.Cloud:
      return ports.openCloud();
    case Call.Settings:
      return ports.openSettings();
    default:
      return undefined;
  }
}

export const requestOf = (raw: string): HomeRequest | null => {
  try {
    const body = JSON.parse(raw) as { feegaHome?: unknown; id?: unknown; call?: unknown; args?: unknown };

    return body.feegaHome === true && typeof body.id === 'number' && typeof body.call === 'string' && Array.isArray(body.args) ? { id: body.id, call: body.call, args: body.args } : null;
  } catch {
    return null;
  }
};

export const replyScript = (id: number, result: unknown): string => `window.__feegaHomeReply(${id},${JSON.stringify(result ?? null)});true;`;

export const stateScript = (view: HomeView): string => `window.__feegaHomeState(${JSON.stringify(view)});true;`;

export const bridgeScript = (): string => `(function(){
var next=0,waiting={},listeners=[];
function ask(call,args){return new Promise(function(done){var id=++next;waiting[id]=done;window.ReactNativeWebView.postMessage(JSON.stringify({feegaHome:true,id:id,call:call,args:args}))})}
window.__feegaHomeReply=function(id,result){var done=waiting[id];delete waiting[id];done&&done(result)};
window.__feegaHomeState=function(view){listeners.forEach(function(handle){handle(view)})};
var all={
landing:function(){return{coming:false,arrival:null}},
onArrival:function(){},arrived:function(){},
state:function(){return ask('state',[])},
onState:function(handle){listeners.push(handle)},
open:function(dir){return ask('open',[dir])},
forget:function(dir){ask('forget',[dir])},
signIn:function(){ask('signIn',[])},
cloud:function(){ask('cloud',[])},
settings:function(){ask('settings',[])},
onProduct:function(){},onFlush:function(){},flushed:function(){},keepStage:function(){},threadNow:function(){},
switchTo:function(){},ask:function(){return Promise.resolve({kind:'none'})}
};
window.feegaDesktop={home:all,ownsRail:true,stretchesPages:true};
})();true;`;
