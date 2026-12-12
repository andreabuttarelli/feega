<script lang="ts">
  import { untrack } from 'svelte';
  import { LOCAL_ORIGIN } from '../messages';
  import { pageOfFile } from '../host/page-route';
  import { pageUrlOf } from './app-address';
  import type { FilesChange } from './files-change';
  import { siteChecks, type SiteChecks } from './site-checks.svelte';
  import { HEARD, Look, siteDriver, type Owner } from './site-driver';
  import { PROBE, probeOrder, type ProbePage } from './site-probe';
  import { Size } from './sizes';

  type Props = { pages: ProbePage[]; base: string; changed: FilesChange | null; moving: boolean; checks?: SiteChecks };

  let { pages, base, changed, moving, checks = siteChecks }: Props = $props();

  const CARDS = '[data-testid=pages-canvas] iframe';
  const SIZES = new Set<string>(Object.values(Size));

  let probing = $state<{ route: string; url: string } | null>(null);
  let probeFrame = $state<HTMLIFrameElement | null>(null);
  const tried = new Set<string>();

  const driver = siteDriver({
    checks: untrack(() => checks),
    post: (win, message) => win.postMessage(message, '*'),
    settled: (win) => win === probeFrame?.contentWindow && (probing = null)
  });

  function cardOf(source: Window): Owner | null {
    const frame = [...document.querySelectorAll<HTMLIFrameElement>(CARDS)].find((one) => one.contentWindow === source);
    const key = frame?.closest<HTMLElement>('[data-key]')?.dataset.key;
    const [route, size, ...rest] = key?.split('::') ?? [];

    return key && rest.length === 0 && SIZES.has(size) ? { key, route } : null;
  }

  const ownerOf = (source: Window): Owner | null => (probing && source === probeFrame?.contentWindow ? { key: `${probing.route}::probe`, route: probing.route } : cardOf(source));

  function onmessage(event: MessageEvent) {
    const source = event.source as Window | null;
    if (!source || !LOCAL_ORIGIN.test(event.origin) || !HEARD.has(event.data?.type)) {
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

  $effect(() => {
    if (moving || probing !== null) {
      return;
    }
    const next = probeOrder(pages, checks.phoned(), checks.changedRoutes()).find((route) => !tried.has(route));
    const target = pages.find((page) => page.route === next)?.target;
    if (next === undefined || target == null) {
      return;
    }
    const timer = setTimeout(() => ((probing = { route: next, url: pageUrlOf(target, base) }), tried.add(next)), PROBE.gapMs);

    return () => clearTimeout(timer);
  });

  $effect(() => {
    if (probing === null) {
      return;
    }
    const timer = setTimeout(() => ((probing = null), checks.forgetAsking()), PROBE.timeoutMs);

    return () => clearTimeout(timer);
  });
</script>

<svelte:window {onmessage} />

{#if probing}
  {#key probing.url}
    <iframe bind:this={probeFrame} class="probe" src={probing.url} title="" tabindex="-1" aria-hidden="true" data-testid="site-probe" style={`width:${PROBE.width}px;height:${PROBE.height}px`}></iframe>
  {/key}
{/if}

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
