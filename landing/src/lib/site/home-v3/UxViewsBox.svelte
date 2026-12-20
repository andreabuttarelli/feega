<script lang="ts">
  import { onMount } from 'svelte';
  import Calendar from '@lucide/svelte/icons/calendar';
  import ChartColumn from '@lucide/svelte/icons/chart-column';
  import Check from '@lucide/svelte/icons/check';
  import Hash from '@lucide/svelte/icons/hash';
  import Lock from '@lucide/svelte/icons/lock';
  import MonitorUp from '@lucide/svelte/icons/monitor-up';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Table2 from '@lucide/svelte/icons/table-2';
  import Type from '@lucide/svelte/icons/type';
  import PersonaAvatar from '../../../../../inspect/src/webview/PersonaAvatar.svelte';
  import { Idle } from '../../../../../inspect/src/webview/avatar-motion';
  import { EDITOR_CLASS, EDITOR_CSS } from './hero/editor-theme';

  type ViewId = 'teams' | 'funnel' | 'billing';

  type TeamRow = {
    org: string;
    plan: string;
    seats: number;
    active: boolean;
    seen: string;
    region: string;
  };

  type FunnelStep = {
    label: string;
    route: string;
    users: string;
    pct: number;
    accent?: boolean;
  };

  type BillingRow = {
    org: string;
    mrr: string;
    seats: string;
    status: 'active' | 'trial';
    renew: string;
    invoice: string;
  };

  const TEAM_ROWS: readonly TeamRow[] = [
    { org: 'Lumen Studio', plan: 'Team', seats: 14, active: true, seen: '2m ago', region: 'eu-west' },
    { org: 'Vela Labs', plan: 'Pro', seats: 6, active: true, seen: '8m ago', region: 'us-east' },
    { org: 'Kova Design', plan: 'Team', seats: 22, active: true, seen: '19m ago', region: 'eu-central' },
    { org: 'Nordic Craft', plan: 'Pro', seats: 4, active: false, seen: '3h ago', region: 'eu-north' },
    { org: 'Solis Cloud', plan: 'Team', seats: 11, active: true, seen: '12m ago', region: 'us-west' },
    { org: 'Arcadia AI', plan: 'Team', seats: 18, active: true, seen: '24m ago', region: 'eu-west' }
  ];

  const FUNNEL_STEPS: readonly FunnelStep[] = [
    { label: 'Landing', route: '/', users: '12,480', pct: 100 },
    { label: 'Pricing', route: '/pricing', users: '7,738', pct: 62 },
    { label: 'Download', route: '/download', users: '5,116', pct: 41, accent: true },
    { label: 'Active app', route: '/workspace', users: '3,619', pct: 29 }
  ];

  const BILLING_ROWS: readonly BillingRow[] = [
    { org: 'Kova Design', mrr: '$660', seats: '22 / 25', status: 'active', renew: 'May 04', invoice: 'inv_9042' },
    { org: 'Lumen Studio', mrr: '$420', seats: '14 / 15', status: 'active', renew: 'May 11', invoice: 'inv_9038' },
    { org: 'Solis Cloud', mrr: '$330', seats: '11 / 12', status: 'active', renew: 'May 18', invoice: 'inv_9031' },
    { org: 'Vela Labs', mrr: '$180', seats: '6 / 8', status: 'trial', renew: 'May 22', invoice: 'inv_9027' },
    { org: 'Arcadia AI', mrr: '$540', seats: '18 / 20', status: 'active', renew: 'May 29', invoice: 'inv_9019' }
  ];

  const VIEW_META: Record<ViewId, { title: string; file: string; source: string; badge: string; readonly: boolean }> = {
    teams: {
      title: 'Active teams',
      file: '.feega/views/teams.json',
      source: 'postgres · DATABASE_URL',
      badge: '5 of 1,482 rows',
      readonly: false
    },
    funnel: {
      title: 'Signup funnel',
      file: '.feega/views/funnel.json',
      source: 'http · PostHog API',
      badge: 'Last 7 days',
      readonly: true
    },
    billing: {
      title: 'Billing seats',
      file: '.feega/views/billing.json',
      source: 'postgres · billing_subscriptions',
      badge: '$42.8k MRR',
      readonly: true
    }
  };

  const WINDOW_WIDTH = 840;
  const WINDOW_HEIGHT = 500;
  const STAGE_INSET = 28;
  const CROP_OVERSHOOT = 1.06;

  let mounted = $state(false);
  let stageWidth = $state(WINDOW_WIDTH);
  let stageHeight = $state(WINDOW_HEIGHT);
  let active = $state<ViewId>('teams');

  const meta = $derived(VIEW_META[active]);
  const fitScale = $derived(
    Math.max(
      ((stageWidth - STAGE_INSET) / WINDOW_WIDTH) * CROP_OVERSHOOT,
      ((stageHeight - STAGE_INSET) / WINDOW_HEIGHT) * CROP_OVERSHOOT
    )
  );

  onMount(() => {
    mounted = true;
  });
</script>

<svelte:head>{@html `<style data-feega-editor-css>${EDITOR_CSS}</style>`}</svelte:head>

<article class="views-box">
  <header class="head">
    <h3>a self-improving harness</h3>
    <p>agents build custom database views, charts, and dashboards inside your editor.</p>
  </header>

  <div class="stage" bind:clientWidth={stageWidth} bind:clientHeight={stageHeight} style:--scale={fitScale}>
    <div class="window {EDITOR_CLASS}">
      <div class="titlebar" aria-hidden="true">
        <i class="r"></i><i class="y"></i><i class="g"></i>
        <span class="win-title">feega / data views</span>
      </div>

      <div class="chrome">
      <aside class="sidebar" aria-label="Custom data views">
        <div class="sb-group">
          <span class="sb-label">Data views</span>

          <button type="button" class="sb-item" class:on={active === 'teams'} onclick={() => (active = 'teams')}>
            <Table2 size={12} />
            <span>Active teams</span>
            <em>DB</em>
          </button>

          <button type="button" class="sb-item" class:on={active === 'funnel'} onclick={() => (active = 'funnel')}>
            <ChartColumn size={12} />
            <span>Signup funnel</span>
            <em>API</em>
          </button>

          <button type="button" class="sb-item" class:on={active === 'billing'} onclick={() => (active = 'billing')}>
            <Hash size={12} />
            <span>Billing seats</span>
            <em>DB</em>
          </button>
        </div>

        <div class="sb-foot">
          <span class="sb-path">{meta.file}</span>
          <span class="agent-pill">
            {#if mounted}
              <PersonaAvatar seed="data-agent" color="#2f6bff" label="data agent" size={16} idle={Idle.Alive} />
            {/if}
            <span>defined by data agent</span>
          </span>
        </div>
      </aside>

      <div class="main">
        <div class="panel-top">
          <div class="title-block">
            <div class="title-line">
              <strong>{meta.title}</strong>
              {#if meta.readonly}
                <span class="ro-pill"><Lock size={9} />Read-only</span>
              {/if}
            </div>
            <span class="source">{meta.source}</span>
          </div>

          <div class="top-right">
            <span class="count">{meta.badge}</span>
            <span class="sync"><RefreshCw size={10} />4s ago</span>
          </div>
        </div>

        {#if active === 'teams'}
          <div class="kpis">
            <div class="kpi">
              <span>Active teams</span>
              <strong>1,482</strong>
            </div>
            <div class="kpi">
              <span>MRR</span>
              <strong>$42.8k</strong>
            </div>
            <div class="kpi accent">
              <span>Conversion</span>
              <strong>4.6%</strong>
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th class="show-col" aria-label="Show on page"><MonitorUp size={10} /></th>
                  <th><span class="th-in"><Type size={10} />org</span></th>
                  <th><span class="th-in"><Type size={10} />plan</span></th>
                  <th><span class="th-in"><Hash size={10} />seats</span></th>
                  <th><span class="th-in"><Check size={10} />live</span></th>
                  <th><span class="th-in"><Calendar size={10} />seen</span></th>
                  <th><span class="th-in"><Type size={10} />region</span></th>
                </tr>
              </thead>
              <tbody>
                {#each TEAM_ROWS as row (row.org)}
                  <tr>
                    <td class="show-col"><span class="jump" aria-hidden="true">↗</span></td>
                    <td class="org">{row.org}</td>
                    <td><span class="plan" class:team={row.plan === 'Team'}>{row.plan}</span></td>
                    <td class="num">{row.seats}</td>
                    <td><i class="dot" class:ok={row.active}></i></td>
                    <td class="muted">{row.seen}</td>
                    <td class="muted">{row.region}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else if active === 'funnel'}
          <div class="funnel">
            <div class="funnel-head">
              <span>7-day visitor conversion</span>
              <span class="delta">-42% drop on /download</span>
            </div>

            <div class="bars">
              {#each FUNNEL_STEPS as step (step.route)}
                <div class="bar-row">
                  <div class="bar-meta">
                    <span class="b-name">{step.label} <code>{step.route}</code></span>
                    <span class="b-val">{step.users} · {step.pct}%</span>
                  </div>
                  <div class="track">
                    <i class="fill" class:accent={step.accent} style="width: {step.pct}%"></i>
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {:else}
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th><span class="th-in"><Type size={10} />org</span></th>
                  <th><span class="th-in"><Hash size={10} />mrr</span></th>
                  <th><span class="th-in"><Hash size={10} />seats</span></th>
                  <th><span class="th-in"><Check size={10} />status</span></th>
                  <th><span class="th-in"><Calendar size={10} />renews</span></th>
                  <th><span class="th-in"><Type size={10} />invoice</span></th>
                </tr>
              </thead>
              <tbody>
                {#each BILLING_ROWS as row (row.org)}
                  <tr>
                    <td class="org">{row.org}</td>
                    <td class="num">{row.mrr}</td>
                    <td class="muted">{row.seats}</td>
                    <td><span class="status" class:active={row.status === 'active'}>{row.status}</span></td>
                    <td class="muted">{row.renew}</td>
                    <td class="muted">{row.invoice}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      </div>
    </div>
    </div>
  </div>
</article>

<style>
  .views-box {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 24px;
    font-family: var(--sx-font);
  }

  .head {
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 10px;
    max-width: 38ch;
    margin-inline: auto;
    padding-inline: 16px;
    text-align: center;
  }

  .head h3 {
    margin: 0;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    letter-spacing: -0.04em;
    line-height: 1.06;
    font-size: clamp(24px, 2.2vw, 32px);
    color: var(--site-ink);
    text-wrap: balance;
  }

  .head p {
    margin: 0;
    font-size: 14.5px;
    line-height: 1.48;
    letter-spacing: -0.015em;
    color: color-mix(in srgb, var(--site-ink) 64%, transparent);
    text-wrap: balance;
  }

  .stage {
    position: relative;
    aspect-ratio: 840 / 500;
    overflow: hidden;
    border-radius: 16px;
    background-color: var(--ux-stage-color);
    background-image: var(--ux-stage-dots);
    background-size: var(--ux-stage-dot-size) var(--ux-stage-dot-size);
  }

  .window {
    position: absolute;
    inset: 28px auto auto 28px;
    display: grid;
    grid-template-rows: 26px minmax(0, 1fr);
    width: 840px;
    height: 500px;
    overflow: hidden;
    transform: scale(var(--scale));
    transform-origin: top left;
    border-radius: 10px 0 0 0;
    background: var(--ui-panel);
  }

  .titlebar {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 11px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    background: var(--ui-menu);
  }

  .titlebar i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .r { background: #ff5f57; }
  .y { background: #febc2e; }
  .g { background: #28c840; }

  .win-title {
    margin-left: 8px;
    font-size: 9.5px;
    color: rgba(255, 255, 255, 0.42);
  }

  .chrome {
    display: grid;
    grid-template-columns: 164px minmax(0, 1fr);
    min-height: 0;
    overflow: hidden;
  }

  .sidebar {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 14px;
    padding: 12px;
    background: var(--ui-bg);
  }

  .sb-group {
    display: grid;
    gap: 4px;
  }

  .sb-label {
    padding: 2px 8px 6px;
    font-size: 9.5px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: rgba(240, 238, 233, 0.42);
  }

  .sb-item {
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    padding: 7px 9px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: rgba(240, 238, 233, 0.66);
    font-family: inherit;
    font-size: 12px;
    text-align: left;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
  }

  .sb-item:hover {
    background: rgba(255, 255, 255, 0.05);
    color: var(--site-ink);
  }

  .sb-item.on {
    background: var(--ui-input);
    color: var(--site-ink);
    font-weight: 500;
  }

  .sb-item span {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sb-item em {
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.06);
    font-size: 8.5px;
    font-style: normal;
    color: rgba(240, 238, 233, 0.5);
  }

  .sb-item.on em {
    background: rgba(255, 81, 0, 0.2);
    color: #ff8a57;
  }

  .sb-foot {
    display: grid;
    gap: 7px;
    padding-top: 8px;
    border-top: 1px solid rgba(255, 255, 255, 0.06);
  }

  .sb-path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 9.5px;
    color: rgba(240, 238, 233, 0.42);
  }

  .agent-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    border-radius: 999px;
    background: rgba(47, 107, 255, 0.14);
    font-size: 9.5px;
    color: #8ab0ff;
    width: max-content;
    max-width: 100%;
  }

  .main {
    display: grid;
    align-content: start;
    gap: 14px;
    min-width: 0;
    padding: 14px;
  }

  .panel-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 12px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  }

  .title-block {
    display: grid;
    gap: 3px;
  }

  .title-line {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .title-line strong {
    font-size: 14px;
    font-weight: 500;
    letter-spacing: -0.02em;
    color: var(--site-ink);
  }

  .ro-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 6px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.07);
    font-size: 9px;
    color: rgba(240, 238, 233, 0.6);
  }

  .source {
    font-size: 10px;
    color: rgba(240, 238, 233, 0.45);
  }

  .top-right {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 10px;
  }

  .count {
    padding: 3px 7px;
    border-radius: 6px;
    background: var(--ui-input);
    color: rgba(240, 238, 233, 0.72);
  }

  .sync {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: rgba(240, 238, 233, 0.46);
  }

  .kpis {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .kpi {
    display: grid;
    gap: 3px;
    padding: 10px 11px;
    border-radius: 9px;
    background: var(--ui-input);
  }

  .kpi span {
    font-size: 9.5px;
    color: rgba(240, 238, 233, 0.48);
  }

  .kpi strong {
    font-size: 18px;
    font-weight: 400;
    letter-spacing: -0.04em;
    color: var(--site-ink);
  }

  .kpi.accent strong {
    color: #ff5100;
  }

  .table-wrap {
    overflow-x: auto;
    border-radius: 9px;
    background: var(--ui-bg);
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11.5px;
  }

  th {
    padding: 8px 9px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    text-align: left;
    font-size: 9.5px;
    font-weight: 500;
    color: rgba(240, 238, 233, 0.48);
    white-space: nowrap;
  }

  .th-in {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  td {
    padding: 8px 9px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.04);
    color: rgba(240, 238, 233, 0.84);
    white-space: nowrap;
  }

  tbody tr:last-child td {
    border-bottom: 0;
  }

  tbody tr:hover {
    background: rgba(255, 255, 255, 0.03);
  }

  .show-col {
    width: 26px;
    text-align: center;
    color: rgba(240, 238, 233, 0.4);
  }

  .jump {
    font-size: 10px;
    color: rgba(240, 238, 233, 0.45);
  }

  .org {
    font-weight: 500;
    color: var(--site-ink);
  }

  .num {
    font-size: 11px;
  }

  .muted {
    font-size: 10.5px;
    color: rgba(240, 238, 233, 0.48);
  }

  .plan {
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
    font-size: 9.5px;
    color: rgba(240, 238, 233, 0.78);
  }

  .plan.team {
    background: rgba(47, 107, 255, 0.2);
    color: #8ab0ff;
  }

  .dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: rgba(240, 238, 233, 0.24);
  }

  .dot.ok {
    background: #30a46c;
  }

  .status {
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(255, 81, 0, 0.16);
    color: #ff8a57;
    font-size: 9.5px;
  }

  .status.active {
    background: rgba(48, 164, 108, 0.18);
    color: #4ade80;
  }

  .funnel {
    display: grid;
    gap: 14px;
    padding: 14px;
    border-radius: 9px;
    background: var(--ui-bg);
  }

  .funnel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 10px;
    color: rgba(240, 238, 233, 0.56);
  }

  .delta {
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(255, 81, 0, 0.18);
    color: #ff8a57;
  }

  .bars {
    display: grid;
    gap: 12px;
  }

  .bar-row {
    display: grid;
    gap: 5px;
  }

  .bar-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
  }

  .b-name {
    color: var(--site-ink);
  }

  .b-name code {
    margin-left: 4px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 10px;
    color: rgba(240, 238, 233, 0.45);
  }

  .b-val {
    font-size: 10.5px;
    color: rgba(240, 238, 233, 0.65);
  }

  .track {
    height: 8px;
    overflow: hidden;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
  }

  .fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: #2f6bff;
  }

  .fill.accent {
    background: #ff5100;
  }

  .sidebar {
    border-right: 1px solid rgba(255, 255, 255, 0.06);
  }

  @media (max-width: 719px) {
    .stage {
      aspect-ratio: 370 / 270;
    }

    .window {
      inset: 24px auto auto 20px;
      transform: scale(0.55);
      box-shadow: 0 24px 56px rgba(0, 0, 0, 0.62);
    }
  }

  @media (min-width: 1100px) {
    .stage {
      aspect-ratio: auto;
    }

    .views-box {
      grid-row: span 2;
      grid-template-rows: subgrid;
    }
  }
</style>
