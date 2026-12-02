<script lang="ts">
  import { GLYPH, LAYER, MARK, type Glyph } from '../../editor-mock/glyphs';
  import { onMount } from 'svelte';
  import Screens from './Screens.svelte';
  import { IDLE_RESUME_MS, canPlay, play } from './demo';
  import {
    AGENT_CHANGE,
    AGENT_REPLY,
    CHAT,
    COMPONENTS,
    COLOURS,
    Comp,
    Act,
    DEMO_RESET,
    DEMO_STEPS,
    type DemoStep,
    Control,
    DEVICE_WIDTH,
    Device,
    ELEMENTS,
    LeftTab,
    Pane,
    Sheet,
    PAGES,
    PageId,
    RightTab,
    Role,
    SEED_CHANGES,
    type Change,
    type El,
    type Message,
    type PropValue,
    type Props
  } from './model';

  const BAG = '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>';
  const DEVICES: Device[] = [Device.Full, Device.Desktop, Device.Tablet, Device.Phone];
  const LEFT_TABS = Object.values(LeftTab);
  const TAB_GLYPH: Record<LeftTab | RightTab, Glyph> = {
    [LeftTab.Layers]: 'tabLayers',
    [LeftTab.Pages]: 'tabPages',
    [LeftTab.Components]: 'tabComponents',
    [RightTab.Properties]: 'tabProperties',
    [RightTab.Changes]: 'tabChanges',
    [RightTab.Ai]: 'tabAi'
  };
  const TAB_ICON_PX = 14;
  const PILL_FROM_DIGITS_VALUE = 10;

  const INDENT_PX = 12;
  const CANVAS_HEIGHT_PX = 660;
  const REPLY_DELAY_MS = 700;
  const ANY_COMP = Object.values(Comp);

  const byId = new Map(ELEMENTS.map((e) => [e.id, e]));
  const initial: Record<string, Props> = Object.fromEntries(ELEMENTS.filter((e) => e.props).map((e) => [e.id, { ...e.props }]));

  let page = $state(PageId.Home);
  let selected = $state('home.title');
  let left = $state(LeftTab.Pages);
  let right = $state(RightTab.Properties);
  let device = $state(Device.Full);
  let pane = $state(Pane.Preview);
  let sheet = $state(Sheet.Closed);
  let values = $state<Record<string, Props>>(structuredClone(initial));
  let changes = $state<Change[]>(structuredClone(SEED_CHANGES));
  let opened = $state<string | null>(null);
  let focused = $state<string | null>(null);
  let messages = $state<Message[]>(structuredClone(CHAT));
  let draft = $state('');
  let canvasWidth = $state(0);
  let canvas = $state<HTMLElement>();
  let colours = $state<Record<string, string>>({});
  let shellEl = $state<HTMLElement>();
  let cursor = $state({ x: 0, y: 0, shown: false, ripple: 0 });

  const current = $derived(PAGES.find((p) => p.id === page)!);
  const rows = $derived(ELEMENTS.filter((e) => e.page === page));
  const el = $derived(byId.get(selected)!);
  const crumbs = $derived(focused ? [el] : trail(el));
  const defs = $derived(el.comp ? COMPONENTS[el.comp].props : []);
  const shownWidth = $derived(DEVICE_WIDTH[device] === null ? Math.round(canvasWidth) : Math.min(DEVICE_WIDTH[device]!, Math.round(canvasWidth)));
  const isText = $derived(['h1', 'text', 'button', 'link'].includes(el.glyph));

  $effect(() => {
    void page;
    void focused;
    for (const node of canvas?.querySelectorAll<HTMLElement>('[data-el]') ?? []) {
      node.toggleAttribute('data-sel', node.dataset.el === selected);
      node.style.color = colours[node.dataset.el!] ?? '';
    }
  });

  function trail(e: El): El[] {
    const out: El[] = [];
    for (let n: El | undefined = e; n; n = n.parent ? byId.get(n.parent) : undefined) {
      out.unshift(n);
    }
    return out;
  }

  function leaveFocus() {
    focused = null;
  }

  function goto(id: PageId) {
    leaveFocus();
    page = id;
    selected = ELEMENTS.find((e) => e.page === id && e.glyph === 'h1')!.id;
  }

  function pick(id: string) {
    selected = id;
    right = RightTab.Properties;
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && focused) {
      leaveFocus();
    }
  }

  function onCanvas(e: MouseEvent) {
    const hit = (e.target as HTMLElement).closest<HTMLElement>('[data-el]');
    if (hit?.dataset.el) {
      pick(hit.dataset.el);
    }
  }

  function openComp(comp: Comp) {
    const target = ELEMENTS.find((e) => e.page === page && e.comp === comp) ?? ELEMENTS.find((e) => e.comp === comp)!;
    page = target.page;
    focused = target.id;
    pick(target.id);
  }

  function instances(comp: Comp) {
    return ELEMENTS.filter((e) => e.comp === comp).length;
  }

  function setProp(name: string, value: PropValue) {
    const before = initial[selected][name];
    values[selected][name] = value;
    const key = `${selected}:${name}`;
    const rest = changes.filter((c) => c.id !== key);
    if (value === before) {
      changes = rest;
      return;
    }
    const shown = `${name}="${before}"`;
    const next = `${name}="${value}"`;
    const tag = `<${el.comp} ${shown} />`;
    const diff = [`- ${tag}`, `+ ${tag.replace(shown, next)}`];
    changes = [{ id: key, prop: name, value: String(value), at: `${el.file}:${el.line}`, time: 'just now', diff, el: selected, name }, ...rest];
  }

  function setColour(hex: string) {
    const key = `${selected}:color`;
    const rest = changes.filter((c) => c.id !== key);
    const tag = `<${el.name.split('.')[0]} class="${el.classes}">`;
    if (hex === el.design.colour) {
      delete colours[selected];
      changes = rest;
      return;
    }
    colours[selected] = hex;
    const diff = [`- ${tag}`, `+ ${tag.replace('">', `" style="color: ${hex}">`)}`];
    changes = [{ id: key, prop: 'color', value: hex, at: `${el.file}:${el.line}`, time: 'just now', diff, el: selected, name: 'color' }, ...rest];
  }

  function revert(c: Change) {
    changes = changes.filter((x) => x.id !== c.id);
    if (c.name === 'color' && c.el) {
      delete colours[c.el];
      return;
    }
    if (c.el && c.name) {
      values[c.el][c.name] = initial[c.el][c.name];
    }
  }

  function revertAll() {
    values = structuredClone(initial);
    colours = {};
    changes = [];
  }

  function send(e: SubmitEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) {
      return;
    }
    messages.push({ role: Role.User, text });
    draft = '';
    setTimeout(() => {
      messages.push({ role: Role.Agent, text: AGENT_REPLY });
      if (!changes.some((c) => c.id === AGENT_CHANGE.id)) {
        changes = [AGENT_CHANGE, ...changes];
      }
    }, REPLY_DELAY_MS);
  }

  const short = (at: string) => at.split('/').pop() ?? at;

  const GLIDE_MS = 1000;
  const TYPE_MS = 70;
  const POLL_MS = 500;
  const VISIBLE_RATIO = 0.4;
  const CURSOR_X_MAX_PX = 60;
  const easeInOutExpo = (t: number) => (t === 0 || t === 1 ? t : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2);
  const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
  const frame = () => new Promise<number>((done) => requestAnimationFrame(done));

  onMount(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const narrow = matchMedia('(max-width: 819.98px)');
    let visible = false;
    let hovering = false;
    let running = false;
    let lastActivity = -IDLE_RESUME_MS;

    const idleMs = () => (hovering ? 0 : Date.now() - lastActivity);
    const stopped = () => !canPlay({ reducedMotion: reduced.matches, visible, wide: !narrow.matches, idleMs: idleMs() });
    const find = (selector: string) => shellEl?.querySelector<HTMLElement>(selector) ?? null;

    function touched() {
      lastActivity = Date.now();
      cursor.shown = false;
    }

    async function glide(step: DemoStep) {
      const target = find(step.target);
      if (!target || !shellEl) {
        return;
      }
      target.scrollIntoView({ block: 'nearest' });
      const box = target.getBoundingClientRect();
      const shell = shellEl.getBoundingClientRect();
      const to = { x: box.left - shell.left + Math.min(box.width / 2, CURSOR_X_MAX_PX), y: box.top - shell.top + box.height / 2 };
      const from = cursor.shown ? { x: cursor.x, y: cursor.y } : { x: to.x, y: shell.height };
      cursor.shown = true;
      const start = await frame();
      for (let now = start; now - start < GLIDE_MS && !stopped(); now = await frame()) {
        const t = easeInOutExpo((now - start) / GLIDE_MS);
        cursor.x = from.x + (to.x - from.x) * t;
        cursor.y = from.y + (to.y - from.y) * t;
      }
      cursor.x = to.x;
      cursor.y = to.y;
    }

    async function perform(step: DemoStep) {
      const target = find(step.target);
      if (!target || stopped()) {
        return;
      }
      cursor.ripple++;
      const actions: Record<Act, () => Promise<void>> = {
        [Act.Click]: async () => target.click(),
        [Act.Type]: async () => {
          const input = target as HTMLInputElement;
          input.focus();
          for (let n = 1; n <= step.value!.length && !stopped(); n++) {
            input.value = step.value!.slice(0, n);
            input.dispatchEvent(new Event('input', { bubbles: true }));
            await sleep(TYPE_MS);
          }
          input.blur();
        },
        [Act.Choose]: async () => {
          const select = target as HTMLSelectElement;
          select.value = step.value!;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      };
      await actions[step.act]();
    }

    function reset() {
      revertAll();
      for (const id of DEMO_RESET) {
        find(`[data-demo="${id}"]`)?.click();
      }
    }

    async function tick() {
      if (running || stopped()) {
        return;
      }
      running = true;
      await play(DEMO_STEPS, { glide, perform, sleep, reset }, stopped);
      running = false;
      cursor.shown = false;
    }

    const watcher = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting), { threshold: VISIBLE_RATIO });
    watcher.observe(shellEl!);
    const poll = setInterval(tick, POLL_MS);
    const enter = () => ((hovering = true), touched());
    const leave = () => ((hovering = false), touched());
    shellEl!.addEventListener('pointerenter', enter);
    shellEl!.addEventListener('pointerleave', leave);
    shellEl!.addEventListener('pointermove', touched);
    shellEl!.addEventListener('pointerdown', touched);
    shellEl!.addEventListener('touchstart', touched, { passive: true });
    shellEl!.addEventListener('keydown', touched);

    return () => {
      clearInterval(poll);
      watcher.disconnect();
    };
  });
</script>

{#snippet ico(name: Glyph, size = 14)}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html GLYPH[name]}</svg>
{/snippet}

{#snippet field(prefix: string, value: string, unit: string)}
  <div class="field"><span class="prefix">{prefix}</span><span class="value">{value}</span><span class="unit">{unit}</span></div>
{/snippet}

{#snippet section(title: string)}
  <div class="head"><span class="chev">{@render ico('chevronDown', 12)}</span>{title}</div>
{/snippet}

{#snippet row(label: string, body: import('svelte').Snippet)}
  <div class="row"><span class="label">{label}</span><div class="control">{@render body()}</div></div>
{/snippet}

<div class="shell" data-testid="hero-app" role="presentation" bind:this={shellEl} onkeydown={onKey}>
  <header class="desk">
    <span class="lights" aria-hidden="true"><i class="r"></i><i class="y"></i><i class="g"></i></span>
    <span class="home" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 16 16">{@html MARK}</svg></span>
    <span class="market" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{@html BAG}</svg></span>
    <span class="chip on"><span class="dot"></span>my-app</span>
    <span class="add" aria-hidden="true">{@render ico('plus', 14)}</span>
    <span class="grow"></span>
    <span class="account">andrea</span>
  </header>

  <div class="app" data-pane={pane}>
    <aside class="left">
      <div class="tab-list" role="tablist" aria-label="left bar">
        {#each LEFT_TABS as t (t)}
          <button type="button" role="tab" class="tab" data-demo="left-{t}" class:on={left === t} aria-selected={left === t} onclick={() => (left = t)}>{@render ico(TAB_GLYPH[t], TAB_ICON_PX)}{t}</button>
        {/each}
      </div>

      <div class="scroll">
        {#if left === LeftTab.Layers}
          <div role="tree" aria-label="layers" class="tree">
            {#each rows as r (r.id)}
              <button type="button" class="lrow" class:picked={r.id === selected} style:padding-left="{8 + (r.depth) * INDENT_PX}px" onclick={() => pick(r.id)}>
                <span class="twist" class:open={rows.some((x) => x.parent === r.id)}>{#if rows.some((x) => x.parent === r.id)}{@render ico('chevronRight', 12)}{/if}</span>
                <svg class="type" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="0.833" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html LAYER[r.glyph]}</svg>
                <span class="name">{r.name}</span>
              </button>
            {/each}
          </div>
        {:else if left === LeftTab.Pages}
          <div class="action"><span>{@render ico('plus', 13)}</span>new page</div>
          <div class="search">search pages</div>
          <div role="tree" aria-label="pages" class="tree">
            {#each PAGES as p (p.id)}
              {#if p.folder}
                <div class="lrow folder" style:padding-left="8px"><span class="twist open">{@render ico('chevronRight', 12)}</span><svg class="type" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="0.833" aria-hidden="true">{@html LAYER.block}</svg><span class="name">{p.folder}</span></div>
              {/if}
              <button type="button" class="lrow" data-demo="page-{p.id}" class:picked={p.id === page} style:padding-left="{8 + (p.folder ? INDENT_PX : 0)}px" onclick={() => goto(p.id)}>
                <span class="twist"></span>
                <svg class="type" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="0.833" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html LAYER[p.folder ? 'repeat' : 'block']}</svg>
                <span class="name">{p.label}</span>
                <span class="count">{p.route}</span>
              </button>
            {/each}
          </div>
        {:else}
          <div class="search">search components</div>
          <div role="tree" aria-label="components" class="tree">
            {#each ANY_COMP as c (c)}
              <button type="button" class="lrow" data-demo="comp-{c}" class:picked={el.comp === c} style:padding-left="8px" onclick={() => openComp(c)}>
                <span class="twist"></span>
                <svg class="type" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="0.833" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html LAYER.button}</svg>
                <span class="name">{c}</span>
                <span class="count">×{instances(c)}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </aside>

    <section class="view">
      {#if pane !== Pane.Preview}<button type="button" class="peek" aria-label="back to the preview" data-testid="phone-peek" onclick={() => (pane = Pane.Preview)}></button>{/if}
      <header class="toolbar">
        <span class="icon on">{@render ico('panelLeft', 15)}</span>
        <span class="icon dim">{@render ico('arrowLeft', 15)}</span>
        <span class="icon dim">{@render ico('arrowRight', 15)}</span>
        <span class="icon">{@render ico('reload', 14)}</span>
        <div class="address"><span class="live"></span><span class="route">{focused ? `${el.comp} · focus` : current.shown}</span></div>
        <div class="devices">
          <div class="segments">
            {#each DEVICES as d (d)}
              <button type="button" class="seg" class:on={device === d} aria-label={d} aria-pressed={device === d} onclick={() => (device = d)}>{@render ico(d)}</button>
            {/each}
          </div>
          <div class="readout"><span>{shownWidth}</span><span>×</span><span>{CANVAS_HEIGHT_PX}</span></div>
        </div>
        <span class="icon">{@render ico('external', 14)}</span>
        <span class="icon on">{@render ico('panelRight', 15)}</span>
      </header>

      <div class="backdrop" bind:clientWidth={canvasWidth}>
        {#if focused}
          <div class="focusbar" data-testid="focus-bar">
            <button type="button" class="back" data-demo="focus-back" onclick={leaveFocus}>{@render ico('arrowLeft', 13)}back to page<kbd>esc</kbd></button>
            <span class="ftitle">{el.comp}</span>
            <span class="ffile">{short(COMPONENTS[el.comp!].file)}</span>
          </div>
        {/if}
        <div class="frame" style:width={DEVICE_WIDTH[device] ? `${DEVICE_WIDTH[device]}px` : '100%'}>
          <div class="page" class:alone={focused} role="presentation" bind:this={canvas} onclick={onCanvas}>
            <Screens {page} {values} focus={focused} />
          </div>
        </div>
        <div class="float">
          <div class="track"><span class="mode on">{@render ico('design')}design</span><span class="mode">{@render ico('hand')}navigate</span></div>
          <span class="icon dim">{@render ico('undo')}</span>
          <span class="icon dim">{@render ico('redo')}</span>
        </div>
      </div>
    </section>

    <aside class="right">
      <div class="tab-list" role="tablist" aria-label="right bar">
        {#each Object.values(RightTab) as t (t)}
          <button type="button" role="tab" class="tab" data-demo="right-{t}" class:on={right === t} aria-selected={right === t} onclick={() => (right = t)}>{@render ico(TAB_GLYPH[t], TAB_ICON_PX)}{t}{#if t === RightTab.Changes && changes.length}<span class="badge" class:pill={changes.length >= PILL_FROM_DIGITS_VALUE} data-testid="changes-badge">{changes.length}</span>{/if}</button>
        {/each}
      </div>

      <div class="scroll">
        {#if right === RightTab.Properties}
          <div class="what">
            <span class="crumbs">
              {#each crumbs as c, i (c.id)}
                {#if i > 0}<span class="sep">›</span>{/if}
                <button type="button" class:current={c.id === selected} onclick={() => pick(c.id)}>{c.name.split('.')[0]}</button>
              {/each}
            </span>
            <span class="where">in {short(el.file)} · <span class="dimmer">{el.comp ? short(COMPONENTS[el.comp].file) : short(el.file)}:{el.line}</span></span>
            {#if el.classes}<code class="classes">{el.classes}</code>{/if}
          </div>

          {#if el.comp}
            <section>
              {@render section('props')}
              {#each defs as d (d.name)}
                {@const v = values[selected][d.name]}
                {#snippet ctl()}
                  {#if d.control === Control.Select}
                    <select class="select" data-demo="prop-{d.name}" aria-label={d.name} value={v} onchange={(e) => setProp(d.name, e.currentTarget.value)}>{#each d.options ?? [] as o (o)}<option value={o}>{o}</option>{/each}</select>
                  {:else if d.control === Control.Toggle}
                    <label class="toggle"><input type="checkbox" aria-label={d.name} checked={v === true} onchange={(e) => setProp(d.name, e.currentTarget.checked)} /><span></span></label>
                  {:else}
                    <input class="text" data-demo="prop-{d.name}" aria-label={d.name} value={String(v)} oninput={(e) => setProp(d.name, e.currentTarget.value)} />
                  {/if}
                {/snippet}
                {@render row(d.name, ctl)}
              {/each}
            </section>
          {/if}

          <section>
            {@render section('size')}
            {#snippet size()}<div class="pair">{@render field('W', el.design.w, 'px')}{@render field('H', el.design.h, 'px')}</div>{/snippet}
            {@render row('size', size)}
          </section>

          <section>
            {@render section('spacing')}
            {#snippet pad()}{@render field('▢', el.design.padding, 'px')}{/snippet}
            {#snippet mar()}{@render field('▢', el.design.margin, 'px')}{/snippet}
            {@render row('padding', pad)}
            {@render row('margin', mar)}
          </section>

          {#if isText}
            <section>
              {@render section('typography')}
              {#snippet font()}<div class="pair"><span class="select plain">{el.design.font}</span><span class="select plain">{el.design.weight}</span></div>{/snippet}
              {#snippet fs()}{@render field('Aa', el.design.size, 'px')}{/snippet}
              {#snippet col()}<div class="colour">{#each COLOURS as c (c.id)}<button type="button" class="swatch" class:on={(colours[selected] ?? el.design.colour) === c.hex} style:background={c.hex} aria-label={c.id} data-demo="colour-{c.id}" onclick={() => setColour(c.hex)}></button>{/each}<span class="hex">{colours[selected] ?? el.design.colour}</span></div>{/snippet}
              {@render row('font', font)}
              {@render row('size', fs)}
              {@render row('colour', col)}
            </section>
          {/if}

          <section>
            {@render section('radius')}
            {#snippet rad()}{@render field('R', el.design.radius, 'px')}{/snippet}
            {@render row('radius', rad)}
          </section>

          <section>
            {@render section('effects')}
            {#snippet op()}{@render field('◐', el.design.opacity, '%')}{/snippet}
            {@render row('opacity', op)}
          </section>
        {:else if right === RightTab.Changes}
          <div class="changes">
            <header class="bar"><span>edits</span><button type="button" class="link" data-demo="revert-all" disabled={!changes.length} onclick={revertAll}>revert all</button></header>
            {#if !changes.length}<p class="empty">no edits yet in this workspace.</p>{/if}
            {#each changes as c (c.id)}
              <div class="citem">
                <div class="what2"><strong>{c.prop}</strong><span class="value">{c.value}</span><span class="meta">{short(c.at)} · {c.time}</span></div>
                <div class="actions">
                  <button type="button" class="link" onclick={() => pick(c.el ?? selected)}>open</button>
                  <button type="button" class="link" aria-expanded={opened === c.id} onclick={() => (opened = opened === c.id ? null : c.id)}>show diff</button>
                  <button type="button" class="link" onclick={() => revert(c)}>revert</button>
                </div>
                {#if opened === c.id}
                  <pre class="diff">{#each c.diff as line (line)}<span class:add={line.startsWith('+')} class:del={line.startsWith('-')}>{line}</span>{/each}</pre>
                {/if}
              </div>
            {/each}
          </div>
        {:else}
          <div class="chat">
            <div class="msgs">
              {#each messages as m, i (i)}
                <p class="msg {m.role}">{m.text}</p>
              {/each}
            </div>
            <form class="composer" onsubmit={send}>
              <span class="ctx">@ {el.name}</span>
              <input aria-label="message" placeholder="ask your agent" bind:value={draft} />
              <button type="submit" aria-label="send" disabled={!draft.trim()}>{@render ico('arrowRight', 14)}</button>
            </form>
          </div>
        {/if}
      </div>
    </aside>
  </div>

  {#if cursor.shown}
    <svg class="cursor" width="22" height="22" viewBox="0 0 24 24" style:transform="translate({cursor.x}px, {cursor.y}px)" aria-hidden="true" data-testid="demo-cursor">
      <path d="M5 3v16l4.5-4.2 3 6.7 2.6-1.2-3-6.6H19Z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round" />
    </svg>
    {#key cursor.ripple}<span class="ripple" style:left="{cursor.x}px" style:top="{cursor.y}px"></span>{/key}
  {/if}

  <nav class="phone-bar" aria-label="views" data-testid="phone-bar">
    <button type="button" class="pb" class:on={pane === Pane.Left} aria-label="layers" data-testid="phone-left" onclick={() => (pane = Pane.Left)}>{@render ico('panelLeft', 18)}</button>
    <button type="button" class="pb" class:on={pane === Pane.Preview} aria-label="preview" data-testid="phone-preview" onclick={() => (pane = Pane.Preview)}>{@render ico('desktop', 18)}</button>
    {#if pane === Pane.Preview}
      <button type="button" class="more" aria-label="page options" data-testid="phone-more" onclick={() => (sheet = Sheet.Open)}><span class="more-route">{current.shown}</span>{@render ico('chevronDown', 16)}</button>
    {:else}
      <span class="grow"></span>
    {/if}
    <button type="button" class="pb" class:on={pane === Pane.Right} aria-label="properties" data-testid="phone-right" onclick={() => (pane = Pane.Right)}>{@render ico('panelRight', 18)}</button>
  </nav>

  {#if sheet === Sheet.Open}
    <button type="button" class="scrim" aria-label="close" data-testid="sheet-scrim" onclick={() => (sheet = Sheet.Closed)}></button>
    <div class="sheet" role="dialog" aria-label="page options" data-testid="phone-sheet">
      <span class="grab"></span>
      <div class="segments wide">
        {#each DEVICES as d (d)}
          <button type="button" class="seg" class:on={device === d} aria-label={d} aria-pressed={device === d} onclick={() => (device = d)}>{@render ico(d)}</button>
        {/each}
      </div>
      {#each PAGES as p (p.id)}
        <button type="button" class="sheet-row" class:picked={p.id === page} onclick={() => (goto(p.id), (sheet = Sheet.Closed))}><span>{p.label}</span><span class="dimmer">{p.route}</span></button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .cursor {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 50;
    pointer-events: none;
    filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.45));
  }

  .ripple {
    position: absolute;
    z-index: 49;
    width: 34px;
    height: 34px;
    margin: -17px 0 0 -17px;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.35);
    pointer-events: none;
    animation: ripple 600ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  @keyframes ripple {
    from {
      opacity: 1;
      transform: scale(0.2);
    }
    to {
      opacity: 0;
      transform: scale(1.4);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .cursor,
    .ripple {
      display: none;
    }
  }

  .shell {
    position: relative;
    --ui-accent: #0a84ff;
    --ui-panel: #181818;
    --ui-text: #cccccc;
    --ui-text-2: color-mix(in srgb, var(--ui-text) 60%, transparent);
    --ui-text-3: color-mix(in srgb, var(--ui-text) 40%, transparent);
    --ui-divider: #2b2b2b;
    --ui-input: color-mix(in srgb, var(--ui-text) 9%, var(--ui-panel));
    --ui-float: color-mix(in srgb, var(--ui-panel) 92%, transparent);
    --ui-backdrop: color-mix(in srgb, var(--ui-text) 6%, #1f1f1f);
    --ui-radius-sm: 4px;
    --ui-radius-md: 6px;
    --sx-ink-2: #b4b1ab;
    --sx-ink-3: #8a8780;
    --sx-accent: #ff5100;
    --sx-hover: rgb(255 255 255 / 0.07);
    --sx-pill: rgb(255 255 255 / 0.1);

    display: flex;
    flex-direction: column;
    width: 100%;
    height: clamp(600px, 88vh, 900px);
    border-radius: 12px;
    overflow: hidden;
    background: #121212;
    border-top: 1px solid #2b2b2b;
    border-bottom: 1px solid #2b2b2b;
    color: var(--ui-text);
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
    font-size: 13px;
    text-align: left;
    line-height: normal;
  }

  button {
    font: inherit;
    color: inherit;
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
  }

  .desk {
    display: flex;
    flex: none;
    align-items: center;
    gap: 4px;
    height: 52px;
    padding: 0 14px 0 14px;
    background: #121212;
    font-size: 15px;
    font-weight: 500;
    letter-spacing: -0.01em;
  }

  .lights {
    display: flex;
    gap: 8px;
    margin-right: 40px;
  }

  .lights i {
    width: 12px;
    height: 12px;
    border-radius: 50%;
  }

  .lights .r {
    background: #ff5f57;
  }

  .lights .y {
    background: #febc2e;
  }

  .lights .g {
    background: #28c840;
  }

  .home,
  .market,
  .add {
    display: grid;
    flex: none;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 999px;
    color: var(--sx-ink-3);
  }

  .market {
    width: 30px;
    height: 30px;
    margin-right: 4px;
    box-shadow: inset 0 0 0 1px var(--sx-pill);
  }

  .chip {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 34px;
    padding: 0 14px;
    border-radius: 999px;
    background: var(--sx-pill);
    color: #fff;
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--sx-accent);
    box-shadow: 0 0 10px rgb(255 81 0 / 0.55);
  }

  .grow {
    flex: 1;
  }

  .account {
    display: flex;
    align-items: center;
    height: 34px;
    padding: 0 14px;
    border-radius: 999px;
    background: var(--sx-hover);
    color: var(--sx-ink-2);
  }

  .app {
    display: grid;
    grid-template-columns: 240px minmax(0, 1fr) 300px;
    flex: 1;
    min-height: 0;
    border-top: 1px solid var(--ui-divider);
  }

  .left,
  .right {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    background: var(--ui-panel);
  }

  .left {
    border-right: 1px solid var(--ui-divider);
  }

  .right {
    border-left: 1px solid var(--ui-divider);
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .tab-list {
    display: flex;
    flex: none;
    align-items: center;
    gap: 2px;
    height: 40px;
    padding: 0 8px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .tab {
    height: 28px;
    padding: 0 10px;
    border-radius: var(--ui-radius-md);
    color: var(--ui-text-2);
    font-size: 12px;
    font-weight: 500;
  }

  .tab {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 0 8px;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    min-width: 16px;
    height: 16px;
    border-radius: 999px;
    background: var(--ui-accent);
    color: #fff;
    font-size: 10px;
    font-weight: 600;
    line-height: 1;
  }

  .badge.pill {
    padding: 0 5px;
  }

  .phone-bar,
  .scrim,
  .sheet,
  .peek {
    display: none;
  }

  .tab:hover {
    color: var(--ui-text);
  }

  .tab.on {
    background: color-mix(in srgb, var(--ui-text) 12%, transparent);
    color: #fff;
  }

  .tree {
    padding: 4px 0;
  }

  .lrow {
    display: flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    height: 26px;
    padding-right: 8px;
    font-size: 12px;
    text-align: left;
  }

  .lrow:hover {
    background: color-mix(in srgb, var(--ui-text) 7%, transparent);
  }

  .lrow.picked {
    background: color-mix(in srgb, var(--ui-accent) 22%, transparent);
    color: #fff;
  }

  .folder {
    color: var(--ui-text-2);
  }

  .twist {
    display: grid;
    place-items: center;
    flex: none;
    width: 14px;
    height: 14px;
    color: var(--ui-text-3);
  }

  .twist.open {
    transform: rotate(90deg);
  }

  .type {
    flex: none;
    color: var(--ui-text-3);
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: 11px;
    white-space: nowrap;
  }

  .action {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 12px;
    border-bottom: 1px solid var(--ui-divider);
    color: var(--ui-text-2);
  }

  .search {
    margin: 8px;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-3);
  }

  .view {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .toolbar {
    display: flex;
    flex: none;
    align-items: center;
    gap: 4px;
    height: 40px;
    padding: 0 8px;
    border-bottom: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: var(--ui-radius-md);
    color: var(--ui-text-2);
  }

  .icon.on {
    color: #fff;
  }

  .icon.dim {
    opacity: 0.4;
  }

  .address {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
    height: 28px;
    padding: 0 10px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  .live {
    width: 6px;
    height: 6px;
    flex: none;
    border-radius: 50%;
    background: #28c840;
  }

  .route {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .devices {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .segments {
    display: flex;
    gap: 2px;
    padding: 2px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  .seg {
    display: grid;
    place-items: center;
    width: 26px;
    height: 24px;
    border-radius: var(--ui-radius-sm);
    color: var(--ui-text-2);
  }

  .seg.on {
    background: color-mix(in srgb, var(--ui-text) 16%, transparent);
    color: #fff;
  }

  .readout {
    display: flex;
    gap: 4px;
    color: var(--ui-text-3);
    font-variant-numeric: tabular-nums;
  }

  .backdrop {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    display: flex;
    justify-content: center;
    background: var(--ui-backdrop);
  }

  .frame {
    max-width: 100%;
    height: 100%;
    overflow-y: auto;
    background: #0f0f10;
    transition: width 220ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  .page {
    min-height: 100%;
  }

  .page.alone {
    height: 100%;
  }

  .focusbar {
    position: absolute;
    top: 12px;
    left: 12px;
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 10px 4px 4px;
    border-radius: 8px;
    background: var(--ui-float);
    box-shadow: inset 0 0 0 1px var(--ui-divider);
    font-size: 12px;
  }

  .focusbar .back {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    border-radius: 6px;
  }

  .focusbar .back:hover {
    background: var(--sx-hover);
  }

  .focusbar kbd {
    padding: 0 5px;
    border-radius: 4px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: 11px;
  }

  .ftitle {
    font-weight: 600;
  }

  .ffile {
    color: var(--ui-text-3);
  }

  .page :global([data-sel]) {
    outline: 2px solid var(--ui-accent);
    outline-offset: -2px;
  }

  .float {
    position: absolute;
    bottom: 14px;
    left: 50%;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    transform: translateX(-50%);
    border-radius: var(--ui-radius-md);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 4px 12px rgb(0 0 0 / 0.3);
    pointer-events: none;
  }

  .track {
    display: flex;
  }

  .mode {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 10px;
    border-radius: var(--ui-radius-md);
    color: var(--ui-text-2);
  }

  .mode.on {
    background: color-mix(in srgb, var(--ui-text) 16%, transparent);
    color: #fff;
  }

  .what {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .crumbs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    color: var(--ui-text-2);
  }

  .crumbs button:hover {
    color: #fff;
  }

  .crumbs .current {
    color: #fff;
    font-weight: 600;
  }

  .sep {
    color: var(--ui-text-3);
  }

  .where {
    color: var(--ui-text-2);
    font-size: 11px;
  }

  .dimmer {
    color: var(--ui-text-3);
  }

  .classes {
    align-self: flex-start;
    padding: 1px 6px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    font-family: ui-monospace, Menlo, monospace;
    font-size: 11px;
  }

  section .head {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 32px;
    padding: 0 10px;
    border-top: 1px solid var(--ui-divider);
    font-weight: 600;
  }

  section:first-of-type .head {
    border-top: 0;
  }

  .chev {
    color: var(--ui-text-3);
  }

  .row {
    display: grid;
    grid-template-columns: 72px minmax(0, 1fr);
    align-items: center;
    gap: 8px;
    min-height: 32px;
    padding: 2px 12px;
  }

  .label {
    color: var(--ui-text-2);
  }

  .control {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .pair > * {
    min-width: 0;
  }

  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    width: 100%;
  }

  .field {
    display: flex;
    flex: 1;
    align-items: center;
    min-width: 0;
    gap: 6px;
    height: 28px;
    padding: 0 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .prefix,
  .unit {
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .value {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .text,
  .select {
    flex: 1;
    width: 100%;
    min-width: 0;
    height: 28px;
    box-sizing: border-box;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: inherit;
    font: inherit;
  }

  .text:focus,
  .select:focus,
  .composer input:focus {
    outline: 1px solid var(--ui-accent);
  }

  .select.plain {
    display: flex;
    align-items: center;
  }

  .toggle input {
    position: absolute;
    opacity: 0;
  }

  .toggle span {
    display: block;
    width: 30px;
    height: 18px;
    border-radius: 9px;
    background: var(--ui-input);
    position: relative;
    cursor: pointer;
  }

  .toggle span::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #cccccc;
    transition: transform 150ms;
  }

  .toggle input:checked + span {
    background: var(--ui-accent);
  }

  .toggle input:checked + span::after {
    transform: translateX(12px);
    background: #fff;
  }

  .toggle input:focus-visible + span {
    outline: 1px solid var(--ui-accent);
  }

  .colour {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .swatch {
    width: 18px;
    height: 18px;
    border-radius: var(--ui-radius-sm);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.2);
  }

  .swatch.on {
    box-shadow: 0 0 0 2px var(--ui-accent);
  }

  .hex {
    font-family: ui-monospace, Menlo, monospace;
    font-size: 12px;
  }

  .changes .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 32px;
    padding: 0 12px;
    border-bottom: 1px solid var(--ui-divider);
    color: var(--ui-text-2);
  }

  .empty {
    margin: 0;
    padding: 12px;
    color: var(--ui-text-3);
  }

  .citem {
    padding: 10px 12px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .what2 {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .value {
    color: var(--ui-text);
  }

  .meta {
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .actions {
    display: flex;
    gap: 12px;
    margin-top: 6px;
  }

  .link {
    color: var(--ui-accent);
    font-size: 12px;
  }

  .link:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .diff {
    display: flex;
    flex-direction: column;
    margin: 8px 0 0;
    padding: 8px;
    overflow-x: auto;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    font-family: ui-monospace, Menlo, monospace;
    font-size: 11px;
  }

  .diff .add {
    color: #4ec97b;
  }

  .diff .del {
    color: #ff6b6b;
  }

  .chat {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }

  .msgs {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
  }

  .msg {
    max-width: 92%;
    margin: 0;
    padding: 8px 10px;
    border-radius: 10px;
    line-height: 1.45;
  }

  .msg.user {
    align-self: flex-end;
    background: color-mix(in srgb, var(--ui-accent) 28%, transparent);
    color: #fff;
  }

  .msg.agent {
    align-self: flex-start;
    background: var(--ui-input);
  }

  .composer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin: 8px;
    padding: 8px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    position: sticky;
    bottom: 8px;
  }

  .ctx {
    flex-basis: 100%;
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .composer input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
  }

  .composer button {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--ui-accent);
    color: #fff;
  }

  .composer button:disabled {
    opacity: 0.35;
    cursor: default;
  }

  @media (max-width: 1099.98px) {
    .app {
      grid-template-columns: 200px minmax(0, 1fr) 260px;
    }
  }

  @media (max-width: 819.98px) {
    .shell {
      position: relative;
      height: 640px;
    }

    .lights {
      margin-right: 12px;
    }

    .account,
    .market {
      display: none;
    }

    .app {
      display: flex;
      overflow: hidden;
      --slide: 280ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    .left,
    .right {
      flex: none;
      width: 90%;
    }

    .left {
      margin-left: 0;
      transition: margin-left var(--slide);
    }

    .app[data-pane='preview'] .left {
      margin-left: -90%;
    }

    .app[data-pane='right'] .left {
      margin-left: -180%;
    }

    .view {
      position: relative;
      flex: none;
      width: 100%;
    }

    .toolbar,
    .float {
      display: none;
    }

    .backdrop {
      flex: 1;
    }

    .peek {
      position: absolute;
      inset: 0;
      z-index: 5;
      display: block;
      background: rgb(0 0 0 / 0.2);
    }

    .phone-bar {
      display: flex;
      flex: none;
      align-items: center;
      gap: 8px;
      height: 56px;
      box-sizing: border-box;
      padding: 6px 8px;
      border-top: 1px solid var(--ui-divider);
      background: var(--ui-panel);
    }

    .pb {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 999px;
      color: var(--ui-text-2);
    }

    .pb.on {
      background: var(--ui-input);
      color: var(--ui-text);
    }

    .more {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 8px;
      min-width: 0;
      height: 44px;
      padding: 0 16px;
      border-radius: 999px;
      background: var(--ui-input);
      color: var(--ui-text-2);
    }

    .more-route {
      flex: 1;
      overflow: hidden;
      text-align: left;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .scrim {
      position: absolute;
      inset: 0;
      z-index: 20;
      display: block;
      background: rgb(0 0 0 / 0.4);
    }

    .sheet {
      position: absolute;
      right: 0;
      bottom: 0;
      left: 0;
      z-index: 21;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px 12px 16px;
      border-radius: 14px 14px 0 0;
      background: var(--ui-panel);
      box-shadow: 0 -1px 0 var(--ui-divider);
    }

    .grab {
      align-self: center;
      width: 36px;
      height: 4px;
      margin-bottom: 6px;
      border-radius: 2px;
      background: var(--ui-divider);
    }

    .segments.wide {
      width: 100%;
    }

    .segments.wide .seg {
      flex: 1;
    }

    .sheet-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 40px;
      padding: 0 8px;
      border-radius: var(--ui-radius-md);
      text-align: left;
    }

    .sheet-row.picked {
      background: var(--ui-input);
    }
  }
</style>
