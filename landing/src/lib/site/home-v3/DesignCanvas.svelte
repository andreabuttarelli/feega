<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import { EDITOR_CLASS } from './design/editor-theme';
  import { FRAMES, PAGE_HTML, TITLE_AFTER, TITLE_BEFORE, editsAt, FINAL_EDITS, Pick, type Edits } from './design-page';

  const FRAME_GAP = 120;
  const LABEL_ROOM = 90;
  const FOCUS_START = 0.2;
  const SIZE_MIN_WIDTH = 700;
  const MOBILE_VIEW_HEIGHT = 1000;
  const MOBILE_QUERY = '(max-width: 899px)';

  type Placed = { key: string; target: string; x: number; y: number; width: number; height: number; label: string; icon: number };

  const placed: Placed[] = FRAMES.reduce<Placed[]>((acc, f, i) => {
    const x = i === 0 ? 0 : acc[i - 1].x + acc[i - 1].width + FRAME_GAP;

    return [...acc, { key: f.label, target: f.label, x, y: 0, width: f.width, height: f.height, label: f.label, icon: i }];
  }, []);

  const boundsOf = (list: Placed[]) => {
    const left = Math.min(...list.map((f) => f.x));
    const right = Math.max(...list.map((f) => f.x + f.width));
    const bottom = Math.max(...list.map((f) => f.y + f.height));

    return { x: left, y: -LABEL_ROOM, width: right - left, height: bottom + LABEL_ROOM };
  };

  const everything = boundsOf(placed);

  let Shell = $state<Component<any> | null>(null);
  let shell = $state<any>(null);
  let host: HTMLDivElement;
  let icons = $state<Component<any>[]>([]);
  let src = $state('');
  let pick = $state(Pick.None);

  const apply = (doc: Document, edits: Edits, k: number): void => {
    const root = doc.documentElement;
    root.style.setProperty('--k', String(k));
    root.toggleAttribute('data-btn', edits.button);
    root.toggleAttribute('data-layout', edits.layout);
    root.setAttribute('data-sel', edits.pick);

    const title = doc.querySelector('.fl-hero-centered .title');
    if (title) {
      title.textContent = edits.text ? TITLE_AFTER : TITLE_BEFORE;
    }
  };

  onMount(() => {
    const scene = document.getElementById('design')!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobile = window.matchMedia(MOBILE_QUERY);
    let frame = 0;
    let last = '';
    let focused = -1;
    let alive = true;

    src = URL.createObjectURL(new Blob([PAGE_HTML], { type: 'text/html' }));

    const focus = (p: number) => {
      if (!shell || reduced || !mobile.matches) {
        return;
      }

      const at = p < FOCUS_START ? 0 : p < 0.55 ? 1 : 2;
      if (at === focused) {
        return;
      }

      focused = at;
      const target = boundsOf([placed[at]]);
      shell.focusOn({ ...target, height: Math.min(target.height, MOBILE_VIEW_HEIGHT) });
    };

    const tick = () => {
      frame = requestAnimationFrame(tick);

      const p = reduced ? 1 : parseFloat(getComputedStyle(scene).getPropertyValue('--p')) || 0;
      focus(p);

      const docs = [...host.querySelectorAll('iframe')].map((el) => ({ el, doc: el.contentDocument }));
      const edits = reduced ? FINAL_EDITS : editsAt(p);
      const key = `${edits.pick}${edits.text}${edits.button}${edits.layout}${docs.map((d) => d.doc?.readyState).join()}`;
      if (key === last) {
        return;
      }

      last = key;
      pick = edits.pick;

      for (const { el, doc } of docs) {
        if (doc && doc.readyState === 'complete') {
          apply(doc, edits, el.offsetWidth / Math.max(el.getBoundingClientRect().width, 1));
        }
      }
    };

    (async () => {
      const [module, monitor, tablet, phone] = await Promise.all([
        import('../../../../../inspect/src/webview/CanvasShell.svelte'),
        import('@lucide/svelte/icons/monitor'),
        import('@lucide/svelte/icons/tablet'),
        import('@lucide/svelte/icons/smartphone')
      ]);
      if (alive) {
        icons = [monitor.default, tablet.default, phone.default];
        Shell = module.default;
        tick();
      }
    })();

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(src);
    };
  });

  const nothing = () => undefined;
  const never = { label: '', title: '', enabled: false };
</script>

<div class="canvas {EDITOR_CLASS}" bind:this={host}>
  {#if Shell && src}
    {@const CanvasShell = Shell}
    <CanvasShell
      bind:this={shell}
      frames={placed}
      bounds={everything}
      startBounds={mobileStart(placed)}
      zoomControls="hidden"
      freezing="never"
      label="Design"
      testid="design-canvas"
      frameLabel={(f: Placed) => f.label}
      srcOf={() => src}
      hitOf={() => never}
      onopen={nothing}
      onclose={nothing}
    >
      {#snippet titleRow(frame: Placed)}
        {@const Icon = icons[frame.icon]}
        <span class="device-name"><Icon size="1.1em" strokeWidth={1.5} /><span class="device-label">{frame.label.split(' ')[0]}</span>{#if frame.width >= SIZE_MIN_WIDTH}<em>{frame.width}×{frame.height}</em>{/if}</span>
        {#if pick && frame.width >= SIZE_MIN_WIDTH}<i class="chip">{pick}</i>{/if}
      {/snippet}
      {#snippet card()}{/snippet}
    </CanvasShell>
  {/if}
</div>

<script lang="ts" module>
  const MOBILE_START = typeof window !== 'undefined' && window.matchMedia('(max-width: 899px)').matches;

  export const mobileStart = <T extends { x: number; y: number; width: number; height: number }>(list: T[]) => {
    const first = MOBILE_START ? [list[0]] : list;
    const left = Math.min(...first.map((f) => f.x));
    const right = Math.max(...first.map((f) => f.x + f.width));
    const bottom = Math.max(...first.map((f) => f.y + f.height));

    return { x: left, y: -90, width: right - left, height: bottom + 90 };
  };
</script>

<style>
  .canvas {
    position: relative;
    min-width: 0;
    min-height: 0;
    pointer-events: none;
    background: var(--ui-canvas-bg);
  }

  .canvas :global(.canvas) {
    position: absolute;
    inset: 0;
  }

  .canvas :global(.zoombar) {
    display: none;
  }

  .device-name {
    min-width: 0;
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
  }

  .device-name em {
    flex: none;
    color: var(--ui-text-3, var(--ui-text-2));
    font-style: normal;
    opacity: 0.7;
  }

  .chip {
    margin-left: auto;
    padding: 0.14em 0.65em;
    border-radius: 999px;
    background: #2f6bff;
    color: #fff;
    font-size: 0.78em;
    font-style: normal;
    font-weight: 500;
    letter-spacing: 0.01em;
  }
</style>
