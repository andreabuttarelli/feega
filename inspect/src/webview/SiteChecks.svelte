<script lang="ts">
  import { canvasFrame } from '../page-effects';
  import { untrack } from 'svelte';
  import { LOCAL_ORIGIN } from '../messages';
  import { pageOfFile } from '../host/page-route';
  import { pageUrlOf } from './app-address';
  import type { FilesChange } from './files-change';
  import { siteChecks, type SiteChecks } from './site-checks.svelte';
  import { CHECKED } from '../messages';
  import { HEARD, Look, siteDriver, type Owner } from './site-driver';
  import { PROBE, leftItsPage, probeOrder, type ProbePage } from './site-probe';
  import { Size } from './sizes';

  type Props = { pages: ProbePage[]; base: string; changed: FilesChange | null; moving: boolean; current?: string; checks?: SiteChecks };

  let { pages, base, changed, moving, current = '', checks = siteChecks }: Props = $props();

  const CARDS = '[data-testid=pages-canvas] iframe';
  const SIZES = new Set<string>(Object.values(Size));

  const PROBES = '[data-testid=site-probe]';

  let probing = $state<{ route: string; url: string }[]>([]);
  const tried = new Set<string>();
  let idle = $state(true);
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const giveUps = new Map<string, ReturnType<typeof setTimeout>>();

  function launch(route: string, url: string) {
    tried.add(route);
    probing = [...probing, { route, url }];
    giveUps.set(route, setTimeout(() => (checks.unanswered(route), drop(route), checks.forgetAsking()), PROBE.timeoutMs));
  }

  function drop(route: string) {
    clearTimeout(giveUps.get(route));
    giveUps.delete(route);
    probing = probing.filter((one) => one.route !== route);
  }

  function touched() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => (idle = true), PROBE.idleMs);
    if (!idle) {
      return;
    }
    idle = false;
    for (const one of [...probing]) {
      tried.delete(one.route);
      drop(one.route);
    }
  }

  const probeOf = (win: Window) => [...document.querySelectorAll<HTMLIFrameElement>(PROBES)].find((one) => one.contentWindow === win);

  const driver = siteDriver({
    checks: untrack(() => checks),
    post: (win, message) => win.postMessage(message, '*'),
    settled: (win) => {
      const route = probeOf(win)?.dataset.route;
      if (route) {
        drop(route);
      }
    }
  });

  function cardOf(source: Window): Owner | null {
    const frame = [...document.querySelectorAll<HTMLIFrameElement>(CARDS)].find((one) => one.contentWindow === source);
    const key = frame?.closest<HTMLElement>('[data-key]')?.dataset.key;
    const [route, size, ...rest] = key?.split('::') ?? [];

    return key && rest.length === 0 && SIZES.has(size) ? { key, route } : null;
  }

  function ownerOf(source: Window): Owner | null {
    const route = probeOf(source)?.dataset.route;

    return route ? { key: `${route}::probe`, route } : cardOf(source);
  }

  function onmessage(event: MessageEvent) {
    const source = event.source as Window | null;
    if (!source || !LOCAL_ORIGIN.test(event.origin) || !HEARD.has(event.data?.type)) {
      return;
    }
    const probe = probeOf(source);
    if (probe && event.data.type === CHECKED && leftItsPage(probe.src, event.data.report?.path ?? '')) {
      checks.gated(probe.dataset.route!);
      drop(probe.dataset.route!);
      return;
    }
    const owner = ownerOf(source);
    if (owner) {
      driver.heard(source, event.data, owner);
    }
  }

  let seen = untrack(() => changed);

  $effect(() => {
    if (!changed || changed === seen) {
      return;
    }
    seen = changed;
    const routes = [...new Set(changed.files.flatMap((file) => pageOfFile(file)?.route ?? []))].filter((route) => pages.some((page) => page.route === route));
    routes.forEach((route) => tried.delete(route));
    checks.touched(routes);
    for (const frame of document.querySelectorAll<HTMLIFrameElement>(CARDS)) {
      const owner = frame.contentWindow && cardOf(frame.contentWindow);
      if (owner && routes.includes(owner.route)) {
        driver.ask(frame.contentWindow!, Look.Fresh);
      }
    }
  });

  const nextProbes = $derived.by(() => {
    if (moving || !idle) {
      return '[]';
    }
    const open = new Set(probing.map((one) => one.route));
    const routes = probeOrder(pages, checks.phoned(), checks.changedRoutes(), current).filter((route) => !tried.has(route) && !open.has(route));

    const next = routes.slice(0, PROBE.concurrency - probing.length).flatMap((route) => {
      const target = pages.find((page) => page.route === route)?.target;

      return target == null ? [] : [{ route, url: pageUrlOf(target, base) }];
    });

    return JSON.stringify(next);
  });

  $effect(() => {
    const next: { route: string; url: string }[] = JSON.parse(nextProbes);
    if (next.length === 0) {
      return;
    }
    const timer = setTimeout(() => next.forEach(({ route, url }) => launch(route, url)), PROBE.gapMs);

    return () => clearTimeout(timer);
  });

  $effect(() => () => (clearTimeout(idleTimer), giveUps.forEach((timer) => clearTimeout(timer))));
</script>

<svelte:window {onmessage} onwheel={touched} onpointermove={touched} onpointerdown={touched} onkeydown={touched} />

{#each probing as one (one.url)}
  <iframe {...canvasFrame} class="probe" src={one.url} title="" tabindex="-1" aria-hidden="true" data-testid="site-probe" data-route={one.route} style={`width:${PROBE.width}px;height:${PROBE.height}px`}></iframe>
{/each}

<style>
  .probe {
    position: fixed;
    top: 0;
    left: -10000px;
    border: 0;
    opacity: 0;
    pointer-events: none;
  }
</style>
