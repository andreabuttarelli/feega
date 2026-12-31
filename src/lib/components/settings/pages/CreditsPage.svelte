<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { invalidateAll } from '$app/navigation';
  import { formatCredits } from '$lib/components/credit-amount-format';
  import { PlanStep, creditsLink, planStep } from '$lib/settings/billing-links';
  import { CREDITS_PLAN_ANCHOR, TOP_UP_ANCHOR } from '$lib/billing-path';
  import { AddOnState, creditsOf, type CreditPlan } from '$lib/credit-plans';
  import { CreditCurrency, type TopUp } from '$lib/credit-ladder';
  import { Access, RECOMMENDED_PLAN_PRICE, Square, columnsOf, perThousand, squaresOf } from '$lib/credits-view';
  import type { AddOnView } from '$lib/server/ai-credits/addon-subscription';
  import { formatAmount, formatDay, formatTime } from './billing-format';
  import { SeatsCase, seatsCaseOf } from '$lib/seats-line';
  import { Zone, clockOf } from '$lib/credits-clock';
  const ACCESS_TEXT: Record<Exclude<Access, Access.Full>, string> = {
    [Access.ReadAndExport]: 'app.settings.billing.cpAccessEnded',
    [Access.ReadOnly]: 'app.settings.billing.cpAccessSeats'
  };

  import { CREDITS_PER_HOUR, MachineProvider, MachineSize, SMALL_EDIT_CREDITS_ABOUT } from '$lib/machine-rates';

  const HOUR_RATES = CREDITS_PER_HOUR[MachineProvider.Agent37];


  type CreditsView = { balance: number; monthly: number; extra: number; monthlyEndsAt: string | null; aiUsed: number; machineUsed: number; currency: CreditCurrency; packs: readonly TopUp[]; plans: readonly CreditPlan[]; plansOpen: boolean; plan: AddOnView | null };

  let { credits, canManage, editors, seatsPaid, access = Access.Full, machinesStopAt = null, cloudPlan = false, onSeeTeams, onManage, loading = false }: { credits: CreditsView; canManage: boolean; editors: number; seatsPaid: number; access?: Access; machinesStopAt?: string | null; cloudPlan?: boolean; onSeeTeams: () => void; onManage: () => void; loading?: boolean } = $props();

  const ALMOST_OUT_SHARE = 0.1;
  const SQUARE_CREDITS = 100;
  const PLAN_GRID_COLUMNS = 20;
  const PLAN_GRID_SQUARES = 100;

  let working = $state<string | null>(null);
  let failed = $state(false);
  let changing = $state(false);
  let topping = $state(false);

  const currency = $derived(credits.currency);
  const money = (amount: number) => formatAmount(Math.round(amount * 100) / 100, currency);
  const day = (iso: string | null) => formatDay(iso) ?? '';
  const seats = $derived(seatsCaseOf({ paid: seatsPaid, editors }));
  const SEATS_KEY: Record<SeatsCase, string> = { [SeatsCase.Free]: '', [SeatsCase.AllUsed]: 'cpSeatsAll', [SeatsCase.SomeFree]: 'cpSeatsSome', [SeatsCase.Short]: 'cpSeatsShort' };
  const onTeams = $derived(seats.kind !== SeatsCase.Free);
  const sharingKey = $derived(cloudPlan ? 'cpSharingOn' : 'cpSharingPlans');
  const plan = $derived(credits.plan);
  const current = $derived(plan?.plan ?? null);
  const planCredits = $derived(current ? creditsOf(current, currency) : 0);
  const ending = $derived(plan?.state === AddOnState.Ending);
  const pastDue = $derived(plan?.state === AddOnState.PastDue);
  const almostOut = $derived(!!current && credits.monthly < planCredits * ALMOST_OUT_SHARE);
  const out = $derived(!!current && credits.monthly + credits.extra <= 0);
  const squares = $derived(current ? squaresOf(planCredits, credits.monthly, { ai: credits.aiUsed, machines: credits.machineUsed }) : []);
  const used = $derived(Math.max(0, planCredits - credits.monthly));
  const planRate = $derived(credits.plans[0] ? perThousand(credits.plans[0].price, creditsOf(credits.plans[0], currency)) : 0);
  const topUpRate = $derived(credits.packs[0] ? perThousand(credits.packs[0].price, credits.packs[0].credits) : 0);
  const selling = $derived(canManage && credits.packs.length > 0);
  const open = $derived(credits.plansOpen);
  const showPlans = $derived(open && (!plan || changing));
  let local = $state(false);
  const stopTime = $derived(machinesStopAt && local ? clockOf(Date.parse(machinesStopAt), Date.now(), Zone.Local) : formatTime(machinesStopAt));

  $effect(() => {
    local = true;
  });
  const renews = $derived(day(plan?.renewsAt ?? credits.monthlyEndsAt));

  const ariaOf = $derived($_('app.settings.billing.cpAria', { values: { left: formatCredits(credits.monthly), total: formatCredits(planCredits) } }));

  async function buy(amount: number) {
    working = `buy-${amount}`;
    failed = false;
    const link = await creditsLink(amount);
    if (link.url) {
      window.location.assign(link.url);
      return;
    }
    failed = true;
    working = null;
  }

  async function run(step: PlanStep, id?: string) {
    working = id ?? step;
    failed = false;
    const result = await planStep(step, id);
    if (result.url) {
      window.location.assign(result.url);
      return;
    }
    failed = result.error !== undefined;
    working = null;
    if (!failed) {
      changing = false;
      await invalidateAll();
    }
  }

  const SQUARE_CLASS: Record<Square, string> = { [Square.Used]: '', [Square.UsedAi]: 'ai', [Square.UsedMachine]: 'machine', [Square.Left]: 'on' };
  const squareClass = (square: Square | number) => (typeof square === 'number' ? 'half' : SQUARE_CLASS[square]);
  const planSquares = (target: CreditPlan) => Math.round(creditsOf(target, currency) / SQUARE_CREDITS);
</script>

{#snippet field(count: number, label: string)}
  <div class="px grid" style="--c:{PLAN_GRID_COLUMNS}" role="img" aria-label={label}>
    {#each Array(PLAN_GRID_SQUARES) as _unused, index (index)}
      <s class:on={index >= PLAN_GRID_SQUARES - count}></s>
    {/each}
  </div>
{/snippet}

{#snippet plans(here: CreditPlan | null)}
  <div class="plans" data-testid="credits-plans" id={here ? undefined : CREDITS_PLAN_ANCHOR}>
    {#each credits.plans as option (option.id)}
      {@const star = option.price === RECOMMENDED_PLAN_PRICE}
      {@const total = formatCredits(creditsOf(option, currency))}
      <div class="plan" class:rec={star} data-testid="credits-plan" data-plan={option.id}>
        {@render field(planSquares(option), $_('app.settings.billing.cpCredits', { values: { count: total } }))}
        <p class="p"><span class="num">{money(option.price)}</span><small>{$_('app.settings.billing.cpMonth')}</small>{#if star}<span class="tag">{$_('app.settings.billing.cpRecommended')}</span>{/if}</p>
        <p class="c">{$_('app.settings.billing.cpCredits', { values: { count: total } })}</p>
        <p class="n">{$_('app.settings.billing.cpRenewed')}</p>
        {#if here?.id === option.id}
          <span class="b here">{$_('app.settings.billing.cpHere')}</span>
        {:else if canManage}
          <button type="button" class="b" class:o={star} disabled={working !== null || pastDue} onclick={() => run(here ? PlanStep.Change : PlanStep.Subscribe, option.id)} data-testid="credits-plan-choose">
            {$_(here ? 'app.settings.billing.cpSwitch' : 'app.settings.billing.cpStart', { values: { count: total } })}
          </button>
        {/if}
      </div>
    {/each}
  </div>
{/snippet}

<div class="cp" data-testid="billing-credits">
  <h1>{$_('app.settings.billing.cpTitle')}</h1>

  {#if failed}
    <p class="alert" role="alert">{$_('app.settings.billing.cpActionFailed')}</p>
  {/if}
  {#if !canManage}
    <p class="alert quiet-alert">{$_('app.settings.billing.cpOwnerOnly')}</p>
  {/if}
  {#if pastDue}
    <p class="alert" role="alert" data-testid="credits-failed">{$_('app.settings.billing.cpFailed')} {#if canManage}<button type="button" class="inline" onclick={onManage}>{$_('app.settings.billing.cpUpdateCard')}</button>{/if}</p>
  {/if}
  {#if access !== Access.Full}
    <p class="alert quiet-alert" data-testid="credits-access">{$_(ACCESS_TEXT[access])}</p>
  {/if}

  {#if loading}
    <section class="hero" aria-busy="true" aria-label={$_('app.settings.billing.cpLoading')}>
      <div class="block pulse"></div>
      <div class="px" style="--c:25">{#each Array(50) as _unused, index (index)}<s class="pulse"></s>{/each}</div>
    </section>
  {:else if current}
    <section class="hero" data-testid="credits-split">
      <div class="row f">
        <div class="left">
          <div class="big" class:low={almostOut} data-testid="credits-balance">{formatCredits(credits.monthly)}</div>
          <div class="after">{$_('app.settings.billing.cpLeft')}<br />{$_('app.settings.billing.cpOf', { values: { total: formatCredits(planCredits) } })}</div>
        </div>
        <div class="q right">{ending ? $_('app.settings.billing.cpEnding', { values: { date: day(plan?.endsAt ?? credits.monthlyEndsAt) } }) : $_('app.settings.billing.cpRenews', { values: { date: renews } })}</div>
      </div>
      <div class="px" style="--c:{columnsOf(squares.length)}" role="img" aria-label={ariaOf}>
        {#each squares as square, index (index)}
          <s class={squareClass(square)} style={typeof square === 'number' ? `--p:${square * 100}%` : ''}></s>
        {/each}
      </div>
      <div class="row q small">
        <span>{$_('app.settings.billing.cpSquare', { values: { count: SQUARE_CREDITS } })}</span>
        <span class="legend" data-testid="credits-legend">
          <span><i class="on"></i>{$_('app.settings.billing.cpLegendLeft', { values: { count: formatCredits(credits.monthly) } })}</span>
          <span><i class="ai"></i>{$_('app.settings.billing.cpLegendAi', { values: { count: formatCredits(credits.aiUsed) } })}</span>
          <span><i class="machine"></i>{$_('app.settings.billing.cpLegendMachines', { values: { count: formatCredits(credits.machineUsed) } })}</span>
        </span>
      </div>
      {#if out}
        <p class="note" data-testid="credits-out">{stopTime ? $_('app.settings.billing.cpOutUntil', { values: { time: stopTime } }) : $_('app.settings.billing.cpOut')}</p>
      {:else if almostOut && !ending}
        <p class="note" data-testid="credits-almost">{$_('app.settings.billing.cpAlmost', { values: { date: renews } })}</p>
      {/if}
    </section>

    <section>
      <h2>{$_('app.settings.billing.cpYour')}</h2>
      <div class="line">
        <span>{$_('app.settings.billing.cpPlan')}</span>
        <span class="q m">{$_('app.settings.billing.cpPlanDetail', { values: { credits: formatCredits(planCredits), price: money(current.price) } })}</span>
        {#if canManage}
          <span class="acts">
            {#if ending}
              <button type="button" class="lk" disabled={working !== null} onclick={() => run(PlanStep.Resume)} data-testid="credits-plan-resume">{$_('app.settings.billing.cpResume')}</button>
            {:else}
              <button type="button" class="q lk dim" disabled={working !== null} onclick={() => run(PlanStep.Cancel)} data-testid="credits-plan-cancel">{$_('app.settings.billing.cpCancel')}</button>
              {#if open && !pastDue}
                <button type="button" class="lk" aria-expanded={changing} onclick={() => (changing = !changing)} data-testid="credits-plan-change">{$_(changing ? 'app.settings.billing.cpClose' : 'app.settings.billing.cpChangePlan')}</button>
              {/if}
            {/if}
          </span>
        {/if}
      </div>
      {#if credits.extra > 0 || selling}
        <div class="line">
          <span>{$_('app.settings.billing.cpExtra')}</span>
          <span class="q m" data-testid="credits-extra">{$_('app.settings.billing.cpExtraDetail', { values: { count: formatCredits(credits.extra) } })}</span>
          {#if selling}<button type="button" class="lk" aria-expanded={topping} onclick={() => (topping = !topping)} data-testid="credits-topup-open">{$_('app.settings.billing.cpTopUp')}</button>{/if}
        </div>
      {/if}
      {#if topping && selling}
        <div class="amounts" id={TOP_UP_ANCHOR}>
          {#each credits.packs as pack (pack.credits)}
            <button type="button" class="lk" disabled={working !== null} onclick={() => buy(pack.credits)} data-testid="credits-buy" data-credits={pack.credits}>
              {working === `buy-${pack.credits}` ? $_('app.settings.billing.cpOpening') : $_('app.settings.billing.cpTopUpFor', { values: { count: formatCredits(pack.credits), price: money(pack.price) } })}
            </button>
          {/each}
          <span class="q">{$_('app.settings.billing.cpTopUpRest', { values: { price: money(topUpRate), plan: money(planRate) } }).replace(/^, /, '')}</span>
        </div>
      {/if}
    </section>

    {#if showPlans && canManage}
      <section>{@render plans(current)}</section>
    {/if}
  {:else if open}
    <section class="hero none">
      <div class="row f">
        <h2>{$_('app.settings.billing.cpRunTitle')}</h2>
        <span class="q">{$_('app.settings.billing.cpVat')}</span>
      </div>
      <p class="sub">{$_('app.settings.billing.cpRunSub', { values: { count: SQUARE_CREDITS } })}</p>
      {@render plans(null)}
      {#if credits.extra > 0}
        <p class="extra q" data-testid="credits-extra">{$_('app.settings.billing.cpExtraKept', { values: { count: formatCredits(credits.extra) } })}</p>
      {/if}
      {#if selling}
        <p class="top-up" id={TOP_UP_ANCHOR}>
          {$_('app.settings.billing.cpTopUpLead')}
          <button type="button" class="under" aria-expanded={topping} onclick={() => (topping = !topping)} data-testid="credits-topup-open">{$_('app.settings.billing.cpTopUpLink')}</button>{$_('app.settings.billing.cpTopUpRest', { values: { price: money(topUpRate), plan: money(planRate) } })}
        </p>
        {#if topping}
          <div class="amounts">
            {#each credits.packs as pack (pack.credits)}
              <button type="button" class="lk" disabled={working !== null} onclick={() => buy(pack.credits)} data-testid="credits-buy" data-credits={pack.credits}>
                {working === `buy-${pack.credits}` ? $_('app.settings.billing.cpOpening') : $_('app.settings.billing.cpTopUpFor', { values: { count: formatCredits(pack.credits), price: money(pack.price) } })}
              </button>
            {/each}
          </div>
        {/if}
      {/if}
    </section>
  {/if}

  <section>
    <h2>{$_('app.settings.billing.cpTeam')}</h2>
    <div class="line">
      {#if onTeams}
        <span>{$_('app.settings.billing.cpCloud')}</span>
        <span class="q m">{$_(`app.settings.billing.${SEATS_KEY[seats.kind]}`, { values: seats })}</span>
        <button type="button" class="lk" onclick={onSeeTeams} data-testid="billing-see-teams">{$_('app.settings.billing.cpSeeTeams')}</button>
      {:else}
        <span>{$_('app.settings.billing.cpSharing')}</span>
        <span class="q m" data-testid="billing-sharing">{$_(`app.settings.billing.${sharingKey}`)}</span>
      {/if}
    </div>
    <div class="line">
      <span>{$_('app.settings.billing.cpEditors')}</span>
      <span class="q m">{$_('app.settings.billing.cpEditorsDetail', { values: { count: editors } })}</span>
      <a class="lk" href="/app/team">{$_('app.settings.billing.cpManage')}</a>
    </div>
    <div class="line" data-testid="credits-costs">
      <span>{$_('app.settings.billing.cpCost')}</span>
      <span class="q m">{$_('app.settings.billing.cpCostMachine', { values: { low: HOUR_RATES[MachineSize.TwoCpuFourGb], high: HOUR_RATES[MachineSize.FourCpuSixteenGb] } })}</span>
      <span class="q">{$_('app.settings.billing.cpCostEdit', { values: { credits: SMALL_EDIT_CREDITS_ABOUT } })}</span>
    </div>
  </section>

  <section>
    <h2>{$_('app.settings.billing.cpInvoices')}</h2>
    <div class="line">
      <span>{$_('app.settings.billing.cpInvoices')}</span>
      <span class="q m">{$_('app.settings.billing.cpInvoicesDetail')}</span>
      {#if canManage}<button type="button" class="lk" onclick={onManage} data-testid="billing-manage">{$_('app.settings.billing.cpOpen')}</button>{/if}
    </div>
  </section>
</div>

<style>
  .cp {
    --bg: var(--sx-bg, #0b0b0b);
    --s1: #141414;
    --s2: #2f2f2f;
    --s3: #3b3b3b;
    --ink: #f0eee9;
    --ink2: #a9a6a0;
    --ink3: #85827c;
    --line: #232323;
    --or: var(--sx-accent, #ff5100);
    --off: #262626;
    --ai: #6e6e6e;
    --machine: #474747;
    width: min(1040px, 100%);
    margin: 0 auto;
    padding: 56px 0 120px;
    color: var(--ink);
    font-family: var(--sans, 'BDO Grotesk', sans-serif);
    font-size: 15px;
    line-height: 1.5;
    font-weight: 500;
    font-variant-numeric: proportional-nums;
    font-feature-settings: 'zero' 0;
    letter-spacing: normal;
  }

  h1,
  h2,
  p {
    margin: 0;
  }

  h1 {
    margin-left: -3px;
    font-weight: 600;
    font-size: 64px;
    line-height: 0.95;
    letter-spacing: -0.045em;
  }

  h2 {
    font-weight: 500;
    font-size: 20px;
    letter-spacing: -0.02em;
  }

  section {
    margin-top: 72px;
  }

  .hero {
    margin-top: 56px;
  }

  .hero.none {
    margin-top: 44px;
  }

  .sub {
    max-width: 52ch;
    margin-top: 6px;
    color: var(--ink2);
  }

  .q {
    color: var(--ink3);
  }

  .small {
    font-size: 15px;
  }

  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 24px;
  }

  .left {
    display: flex;
    align-items: flex-end;
    flex-wrap: wrap;
    gap: 18px;
  }

  .right {
    text-align: right;
  }

  .big {
    margin-left: -6px;
    font-weight: 500;
    font-size: 112px;
    line-height: 0.86;
    letter-spacing: -0.055em;
  }

  .big.low {
    color: var(--or);
  }

  .after {
    padding-bottom: 4px;
    color: var(--ink2);
    font-size: 17px;
  }

  .px {
    display: grid;
    gap: 4px;
    grid-template-columns: repeat(var(--c), 1fr);
  }

  .hero > .px {
    margin: 36px 0 16px;
  }

  .after {
    margin-left: 6px;
  }

  .px s {
    aspect-ratio: 1;
    border-radius: 1.5px;
    background: var(--off);
  }

  .px s.on {
    background: var(--or);
  }

  .px s.ai,
  i.ai {
    background: var(--ai);
  }

  .px s.machine,
  i.machine {
    background: var(--machine);
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 20px;
  }

  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .legend i {
    width: 10px;
    height: 10px;
    border-radius: 1.5px;
  }

  .legend i.on {
    background: var(--or);
  }

  .px s.half {
    background: linear-gradient(90deg, var(--off) var(--p), var(--or) var(--p));
  }

  .pulse {
    animation: pulse 1.4s ease-in-out infinite;
  }

  .block {
    display: block;
    font-size: 0;
    color: transparent;
    background: var(--off);
    border-radius: 8px;
    width: 220px;
    height: 96px;
  }

  @keyframes pulse {
    50% {
      opacity: 0.45;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .pulse {
      animation: none;
    }
  }

  .note,
  .alert {
    margin-top: 20px;
    color: var(--ink2);
  }

  .alert {
    margin: 24px 0 0;
    padding: 14px 0;
    border-top: 1px solid var(--or);
    border-bottom: 1px solid var(--line);
    color: var(--ink);
  }

  .quiet-alert {
    border-top-color: var(--line);
    color: var(--ink3);
  }

  .plans {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0;
    margin-top: 28px;
  }

  .plan {
    display: flex;
    flex-direction: column;
    padding: 28px;
    border-radius: 14px;
  }

  .plan.rec {
    background: var(--s1);
  }

  .plan .px {
    margin-bottom: 28px;
  }

  .p {
    display: flex;
    align-items: baseline;
    margin: 14px 0 6px -2px;
    line-height: 1;
  }

  .num {
    font-size: 52px;
    letter-spacing: -0.05em;
    font-weight: 500;
  }

  .p small {
    margin-left: 6px;
    color: var(--ink3);
    font-size: 15px;
  }

  .tag {
    margin-left: auto;
    color: var(--or);
    font: 12px/1 'Fragment Mono', ui-monospace, monospace;
  }

  .c {
    font-size: 17px;
  }

  .n {
    margin: 2px 0 26px;
    color: var(--ink3);
  }

  button {
    font-family: inherit;
  }

  .b {
    display: grid;
    place-items: center;
    width: 100%;
    height: 44px;
    margin-top: auto;
    border: 0;
    border-radius: 8px;
    background: var(--s2);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .b:hover:not(:disabled) {
    background: var(--s3);
  }

  .b.o {
    background: var(--or);
    color: #fff;
  }

  .b.here {
    cursor: default;
    color: var(--ink3);
  }

  .b:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .top-up,
  .extra {
    margin-top: 28px;
    color: var(--ink3);
  }

  .under,
  .lk,
  .inline {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
  }

  .under {
    text-decoration: underline;
    text-underline-offset: 4px;
    text-decoration-color: var(--ink3);
  }

  .inline {
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .lk:hover:not(:disabled),
  .under:hover {
    color: var(--or);
  }

  .lk.dim {
    color: var(--ink3);
  }

  .lk:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .amounts {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px 28px;
    padding: 18px 0;
    border-top: 1px solid var(--line);
  }

  .b:focus-visible,
  .lk:focus-visible,
  .under:focus-visible,
  .inline:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--or);
    outline-offset: 3px;
    border-radius: 4px;
  }

  .line {
    display: grid;
    grid-template-columns: 200px 1fr auto;
    align-items: center;
    gap: 24px;
    padding: 20px 0;
    border-top: 1px solid var(--line);
  }

  .line:last-of-type {
    border-bottom: 1px solid var(--line);
  }

  .line a {
    color: var(--ink);
    text-decoration: none;
  }

  h2 + .line {
    margin-top: 16px;
  }

  .acts {
    display: flex;
    gap: 20px;
  }

  @media (max-width: 700px) {
    .cp {
      padding-top: 28px;
    }

    h1 {
      font-size: 48px;
    }

    .big {
      font-size: 84px;
    }

    .after {
      margin-left: 0;
    }

    section {
      margin-top: 56px;
    }

    .plans {
      grid-template-columns: 1fr;
      gap: 4px;
    }

    .plan {
      padding: 24px 0;
    }

    .plan.rec {
      margin: 0 -20px;
      padding: 24px 20px;
      border-radius: 0;
    }

    .row.f {
      flex-direction: column;
      gap: 4px;
    }

    .right {
      text-align: left;
    }

    .line {
      grid-template-columns: 1fr auto;
      gap: 4px 16px;
    }

    .line .m {
      grid-row: 2;
      grid-column: 1 / -1;
    }

    .px {
      gap: 3px;
    }
  }
</style>
