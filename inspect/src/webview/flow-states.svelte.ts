import { untrack } from 'svelte';
import type { TestAccount } from '../host/test-account';
import { accountLogin } from './account-login';
import { brokenKeys, visibleReach } from './card-alert';
import { Reach, cardReplay, type Reached } from './card-replay';
import { cardContext, cardSrc, needsSignIn, type Facts } from './card-source';
import { DATA_PREFIX } from './canvas-capture';
import type { CanvasFrame } from './canvas-layout';
import { isExternal } from './external-pages';
import { Gate, loginRouteOf, probeGates, type Gates } from './flow-gates';
import { signedOutLanding } from './gate-probe';
import { planOf, type CardPlan } from './state-card';

type Deps = {
  frames: () => CanvasFrame[];
  routes: () => string[];
  base: () => string;
  synced: () => boolean;
  account: () => TestAccount | null;
  removed: () => string[];
  moving: () => boolean;
  rerun: (keys: string[]) => void;
  speak?: (path: string) => string;
};

const known = new Map<string, Gates>();

const cardFrames = '[data-testid=pages-canvas] [data-key] iframe';

const planSignature = (plan: CardPlan) => JSON.stringify(plan);

export function flowStates(deps: Deps) {
  let gates = $state<Gates>({ ...known.get(deps.base()) });
  let reached = $state<Record<string, Reached>>({});
  let accountIn = $state(false);
  let probing = false;
  let signing = false;

  const session = $derived(deps.synced() || accountIn);
  const facts = $derived<Facts>({ base: deps.base(), gates, session, speak: deps.speak });
  const plans = $derived(Object.fromEntries(deps.frames().flatMap((f) => (f.variant ? [[f.key, planOf(f.variant)] as const] : [])).filter((pair): pair is [string, CardPlan] => pair[1] !== null)));
  const planOfFrame = (f: CanvasFrame): CardPlan | null => plans[f.key] ?? null;

  const replay = cardReplay({
    frames: () => [...document.querySelectorAll<HTMLIFrameElement>(cardFrames)].flatMap((el) => (el.contentWindow && el.src ? [{ card: el.closest('[data-key]')!.getAttribute('data-key')!, win: el.contentWindow, origin: new URL(el.src).origin }] : [])),
    plans: () => plans,
    listen: (handler) => {
      const heard = (e: MessageEvent) => handler({ source: e.source, data: e.data });
      window.addEventListener('message', heard);

      return () => window.removeEventListener('message', heard);
    },
    changed: (card, state) => (reached = { ...reached, [card]: state })
  });

  async function probe() {
    const todo = deps.routes().filter((route) => gates[route] === undefined && !isExternal(route) && !route.includes('['));
    if (probing || todo.length === 0) {
      return;
    }
    probing = true;
    const landing = signedOutLanding(deps.base());
    await probeGates(todo, landing.land, (route, gate) => {
      gates = { ...gates, [route]: gate };
      known.set(deps.base(), gates);
    });
    landing.close();
    probing = false;
  }

  async function signIn() {
    const account = deps.account();
    const login = loginRouteOf(deps.routes());
    if (signing || !account || !login || deps.synced() || accountIn) {
      return;
    }
    signing = true;
    accountIn = await accountLogin(deps.base(), login, account);
    signing = false;
  }

  $effect(() => {
    void deps.routes();
    if (!deps.moving()) {
      untrack(() => void probe());
    }
  });

  $effect(() => {
    if (Object.values(gates).includes(Gate.Protected)) {
      untrack(() => void signIn());
    }
  });

  let signatures: Record<string, string> = {};

  $effect(() => {
    const now = Object.fromEntries(Object.entries(plans).map(([key, plan]) => [key, planSignature(plan)]));
    const changed = Object.keys(now).filter((key) => signatures[key] !== undefined && signatures[key] !== now[key]);
    signatures = now;
    if (changed.length > 0) {
      untrack(() => deps.rerun(changed));
    }
  });

  return {
    get gates() {
      return gates;
    },
    get broken() {
      const here = new Set(deps.frames().map((f) => f.key));

      return brokenKeys(reached, deps.removed()).filter((key) => here.has(key));
    },
    isCard: (f: CanvasFrame) => f.variant === undefined || plans[f.key] !== undefined,
    srcOf: (f: CanvasFrame) => cardSrc({ route: f.route, target: f.target, variant: f.variant !== undefined }, planOfFrame(f), facts),
    nameOf: (f: CanvasFrame) => (planOfFrame(f)?.data ? `${DATA_PREFIX}${planOfFrame(f)!.data}` : undefined),
    holdBack: (f: CanvasFrame) => planOfFrame(f) !== null && visibleReach(reached[f.key]) !== Reach.Held,
    contextOf: (f: CanvasFrame) => cardContext(f.route, planOfFrame(f), facts),
    needsSignIn: (f: CanvasFrame) => needsSignIn(f.route, planOfFrame(f), facts),
    reachOf: (key: string): Reached | undefined => reached[key],
    reset: replay.reset,
    close: replay.close
  };
}
