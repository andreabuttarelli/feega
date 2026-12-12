<script lang="ts">
  import { stageLabel } from '$lib/crm/stages';
  import type { Funnel } from '$lib/crm/funnel';

  let { funnel, total }: { funnel: Funnel; total: number } = $props();

  const percent = (value: number | null) => (value === null ? '—' : `${value}%`);
  const widest = $derived(Math.max(1, ...funnel.steps.map((step) => step.reached ?? step.count)));
</script>

<div class="tiles" data-testid="crm-pipeline-tiles">
  <div class="tile"><span class="value">{total}</span><span class="label">Contacts</span></div>
  <div class="tile"><span class="value">{percent(funnel.replyRate)}</span><span class="label">Replies ÷ contacted</span></div>
  <div class="tile"><span class="value">{funnel.callsThisWeek}</span><span class="label">Calls this week</span></div>
</div>

<h2>Funnel</h2>
<ul class="bars funnel" data-testid="crm-funnel">
  {#each funnel.steps as step (step.stage)}
    {@const size = step.reached ?? step.count}
    <li>
      <span class="name">{stageLabel(step.stage)}</span>
      <span class="track"><span class="fill" class:lost={step.reached === null} style:width="{(size / widest) * 100}%"></span></span>
      <span class="count">{size}</span>
      <span class="share">{step.reached === null ? '' : percent(step.conversion)}</span>
    </li>
  {/each}
</ul>
<p class="note">Bars count contacts that reached each stage or went past it, lost ones left out. The percentage is the conversion from the stage above.</p>
