<svelte:options css="injected" />

<script lang="ts">
  import { untrack } from 'svelte';
  import { CHECK } from '../messages';
  import type { CardRects } from './card-rects.svelte';
  import type { CanvasFrame } from './canvas-layout';
  import { MarkOrder, ON_ELEMENT, inPage, type DrawingPage } from './in-page';
  import { issueKey, toneOf, type Pin } from './check-markers';
  import { siteChecks, type SiteChecks } from './site-checks.svelte';
  import { RULES, bridgeRules, type Box, type Issue } from './site-issues';
  import { fixPrompt } from './site-fix';

  type Props = { frames: CanvasFrame[]; fileOf: (route: string) => string | null; onask: (prompt: string) => void; checks?: SiteChecks; offsets?: Record<string, number>; rects?: CardRects | null; page?: DrawingPage | null; gliding?: boolean };

  let { frames, fileOf, onask, checks = siteChecks, offsets = {}, rects = null, page = null, gliding = false }: Props = $props();

  const RECHECK_MS = 600;
  const MARKS = 'check';
  const FRAMES = '[data-testid=pages-canvas] [data-key]';

  let hot = $state<string | null>(null);
  let pinned = $state<string | null>(null);

  const shown = $derived(
    checks.markers
      ? frames.flatMap((frame) => {
          const found = checks.marksFor(frame.key);

          return found ? [{ frame, ...found }] : [];
        })
      : []
  );

  const fresh = (frame: CanvasFrame, width: number) => Math.round(frame.width) === Math.round(width);

  const recheck = new Map<string, ReturnType<typeof setTimeout>>();
  const askedAt = new Map<string, number>();

  $effect(() => {
    for (const { frame, width } of shown) {
      if (fresh(frame, width)) {
        askedAt.delete(frame.key);
        continue;
      }
      if (recheck.has(frame.key) || askedAt.get(frame.key) === frame.width) {
        continue;
      }
      recheck.set(
        frame.key,
        setTimeout(() => {
          recheck.delete(frame.key);
          askedAt.set(frame.key, frame.width);
          const holder = [...document.querySelectorAll<HTMLElement>(FRAMES)].find((one) => one.dataset.key === frame.key);
          holder?.querySelector('iframe')?.contentWindow?.postMessage({ type: CHECK, rules: bridgeRules(), fresh: true }, '*');
        }, RECHECK_MS)
      );
    }
  });

  $effect(() => () => recheck.forEach((timer) => clearTimeout(timer)));

  $effect(() => {
    if (gliding) {
      hot = null;
      pinned = null;
    }
  });

  $effect(() => {
    const marks = shown.flatMap(({ frame, marks }) => marks.pins.map(({ issue }) => ({ card: frame.key, slot: issue.src!, target: { source: issue.src!, index: 0 } })));
    untrack(() => rects?.follow(MARKS, marks));
  });

  $effect(() => () => rects?.follow(MARKS, []));

  const rectOf = (frame: CanvasFrame, pin: Pin) => rects?.of(MARKS, frame.key, pin.issue.src!);

  const gone = (frame: CanvasFrame, pin: Pin) => {
    const rect = rectOf(frame, pin);

    return rect === null || (rect !== undefined && rect.width === 0 && rect.height === 0);
  };

  function boxOf(frame: CanvasFrame, pin: Pin): Box {
    const rect = rectOf(frame, pin);

    return rect ? { x: rect.x, y: rect.y, w: rect.width, h: rect.height } : { ...pin.box, y: pin.box.y - (offsets[frame.key] ?? 0) };
  }

  const inView = (frame: CanvasFrame, { y, h }: Box) => y < frame.height && y + h > 0;

  const drawn = (frame: CanvasFrame, pins: Pin[]) => pins.filter((pin) => !gone(frame, pin) && (page !== null || inView(frame, boxOf(frame, pin))));

  const idOf = (frame: CanvasFrame, pin: Pin) => `${frame.key}#${pin.n}`;

  function fix(frame: CanvasFrame, issue: Issue) {
    onask(fixPrompt({ route: frame.route, path: frame.target ?? frame.route, issues: [issue], count: 1, worst: issue.severity, checked: true, changed: false }, fileOf(frame.route), issue));
    pinned = null;
  }

  function ignore(issue: Issue) {
    checks.ignore(issue);
    pinned = null;
  }

  const open = (id: string) => hot === id || pinned === id;
  const toggle = (id: string) => (pinned = pinned === id ? null : id);
</script>

<div class="markers" data-testid="check-markers">
  {#each shown as { frame, marks, width } (frame.key)}
    {#if fresh(frame, width)}
      <div class="frame" style={`left:${frame.x}px;top:${frame.y}px;width:${frame.width}px;height:${frame.height}px`} data-key={frame.key}>
        {#each drawn(frame, marks.pins) as pin (pin.n)}
          {@const id = idOf(frame, pin)}
          {@const box = boxOf(frame, pin)}
          <span class="spot" class:away={!inView(frame, box)} data-tone={toneOf(pin.issue.severity)} data-testid="check-outline" style={`left:${box.x}px;top:${box.y}px;width:${Math.min(box.w, frame.width - box.x)}px;height:${Math.min(box.h, frame.height - box.y)}px`}>
            <span class="box" data-tone={toneOf(pin.issue.severity)} use:inPage={{ page, id: `check:${pin.n}`, at: { source: pin.issue.src!, index: 0 }, place: ON_ELEMENT, order: MarkOrder.Problem }}>{#if page}<i class="dot picture">{pin.n}</i>{/if}</span>
            <span class="tip" role="presentation" onmouseenter={() => (hot = id)} onmouseleave={() => (hot = null)}>
              <button type="button" class="dot" class:ghost={page !== null} data-testid="check-dot" aria-label={`Problem ${pin.n}: ${pin.issue.message}`} onpointerdown={(e) => e.stopPropagation()} onclick={() => toggle(id)}>{pin.n}</button>
              {#if open(id)}
                <span class="pop" role="dialog" data-testid="check-popover" onpointerdown={(e) => e.stopPropagation()}>
                  <b>{RULES[pin.issue.kind].label}</b>
                  <span class="text">{pin.issue.message}</span>
                  <span class="actions">
                    <button type="button" class="act" data-testid="check-fix" onclick={() => fix(frame, pin.issue)}>Fix with agent</button>
                    <button type="button" class="act quiet" data-testid="check-ignore" onclick={() => ignore(pin.issue)}>Ignore</button>
                  </span>
                </span>
              {/if}
            </span>
          </span>
        {/each}
        {#if marks.loose.length > 0}
          {@const id = `${frame.key}#loose`}
          <span class="loose" data-tone={toneOf(marks.loose[0].severity)}>
            <span class="tip" role="presentation" onmouseenter={() => (hot = id)} onmouseleave={() => (hot = null)}>
              <button type="button" class="chip" data-testid="check-chip" onpointerdown={(e) => e.stopPropagation()} onclick={() => toggle(id)}>{marks.loose.length}</button>
              {#if open(id)}
                <span class="pop list" role="dialog" data-testid="check-list" onpointerdown={(e) => e.stopPropagation()}>
                  {#each marks.loose as issue (issueKey(issue))}
                    <span class="row">
                      <b>{RULES[issue.kind].label}</b>
                      <span class="text">{issue.message}</span>
                      <span class="actions">
                        <button type="button" class="act" onclick={() => fix(frame, issue)}>Fix with agent</button>
                        <button type="button" class="act quiet" onclick={() => ignore(issue)}>Ignore</button>
                      </span>
                    </span>
                  {/each}
                </span>
              {/if}
            </span>
          </span>
        {/if}
      </div>
    {/if}
  {/each}
</div>

<style>
  .markers,
  .frame {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .frame {
    inset: auto;
  }

  .spot {
    position: absolute;
  }

  .spot.away {
    visibility: hidden;
  }

  .spot,
  .box {
    --tone: var(--ui-orange);
  }

  .box {
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    border: calc(1.5px / var(--zoom)) solid var(--tone);
    border-radius: calc(3px / var(--zoom));
    background: color-mix(in srgb, var(--tone) 8%, transparent);
  }

  .spot[data-tone='error'],
  .box[data-tone='error'],
  .loose[data-tone='error'] {
    --tone: var(--ui-danger, #e5484d);
  }

  .tip {
    position: absolute;
    top: calc(-7.5px / var(--zoom));
    left: calc(-7.5px / var(--zoom));
    pointer-events: auto;
  }

  .dot,
  .chip {
    display: grid;
    place-items: center;
    width: calc(18px / var(--zoom));
    height: calc(18px / var(--zoom));
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--tone, var(--ui-orange));
    color: #fff;
    font-size: calc(11px / var(--zoom));
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
  }

  .dot.picture {
    position: absolute;
    top: calc(-9px / var(--zoom));
    left: calc(-9px / var(--zoom));
    font-style: normal;
  }

  .dot.ghost {
    opacity: 0;
  }

  .loose {
    --tone: var(--ui-orange);
    position: absolute;
    right: 0;
    bottom: 100%;
    height: calc(26px / var(--zoom));
  }

  .loose .tip {
    position: relative;
    top: auto;
    left: auto;
  }

  .chip {
    width: auto;
    min-width: calc(18px / var(--zoom));
    padding: 0 calc(6px / var(--zoom));
    border-radius: calc(9px / var(--zoom));
  }

  .pop {
    position: absolute;
    top: calc(100% + 4px / var(--zoom));
    left: 0;
    z-index: 5;
    display: grid;
    gap: calc(4px / var(--zoom));
    width: calc(260px / var(--zoom));
    padding: calc(10px / var(--zoom));
    border-radius: calc(10px / var(--zoom));
    background: var(--ui-menu);
    color: var(--ui-text);
    box-shadow:
      0 0 0 calc(1px / var(--zoom)) color-mix(in srgb, var(--ui-text) 12%, transparent),
      0 calc(8px / var(--zoom)) calc(24px / var(--zoom)) color-mix(in srgb, #000 35%, transparent);
    font-size: calc(12px / var(--zoom));
    line-height: 1.4;
    text-align: left;
  }

  .pop.list {
    right: 0;
    left: auto;
    gap: calc(10px / var(--zoom));
  }

  .row {
    display: grid;
    gap: calc(4px / var(--zoom));
  }

  .text {
    color: var(--ui-text-2);
  }

  .actions {
    display: flex;
    gap: calc(6px / var(--zoom));
    margin-top: calc(4px / var(--zoom));
  }

  .act {
    padding: calc(4px / var(--zoom)) calc(8px / var(--zoom));
    border: 0;
    border-radius: calc(6px / var(--zoom));
    background: var(--ui-accent);
    color: #fff;
    font-size: calc(11px / var(--zoom));
    cursor: pointer;
  }

  .act.quiet {
    background: var(--ui-input);
    color: var(--ui-text-2);
  }
</style>
