<script lang="ts">
  import BarsLine from '$lib/components/admin/BarsLine.svelte';
  import Tile from '$lib/components/admin/Tile.svelte';
  import { money } from '$lib/admin/money';

  let { data } = $props();
</script>

{#await data.sandbox then sandbox}
  {#if sandbox}
    <h2>Sandbox cost</h2>
    <div class="tiles">
      <Tile value={`$${(sandbox.monthToDateMicros / 1_000_000).toFixed(2)}`} label="Sandbox this month" />
      <Tile value={`$${(sandbox.projectedMicros / 1_000_000).toFixed(2)}`} label="Projected month" />
      <Tile value={sandbox.running} label="Running now" />
      <Tile value={sandbox.worstCaseBooked} label="Booked at worst case" />
    </div>
  {/if}
{/await}

{#await data.billing}
  <p class="empty">Reading Stripe...</p>
{:then billing}
{@const cash = (cents: number) => money(cents, billing?.currency ?? 'eur')}
{#if billing}
  <div class="tiles">
    <Tile value={cash(billing.mrrCents)} label="MRR" />
    <Tile value={billing.activeSubscriptions} label="Active subscriptions" />
    <Tile value={cash(billing.arpuCents)} label="ARPU" />
    <Tile value={cash(billing.revenueInRangeCents)} label="Revenue in range" />
  </div>

  <h2>MRR</h2>
  <BarsLine points={billing.mrrTrend.map((point) => ({ day: point.day, value: point.mrrCents }))} label="MRR per day" kind="money" currency={billing.currency} valueName="MRR" />

  <h2>Revenue</h2>
  <BarsLine points={billing.revenue.map((point) => ({ day: point.day, value: point.cents, total: point.totalCents }))} label="Paid invoices per day and cumulative" kind="money" currency={billing.currency} valueName="Paid per day" />

  <h2>Active subscriptions by plan</h2>
  <div class="scroll"><table>
    <thead><tr><th>Plan</th><th>Subscriptions</th><th>MRR</th></tr></thead>
    <tbody>
      {#each billing.byPlan as row (row.plan)}
        <tr><td>{row.plan}</td><td>{row.subscriptions}</td><td>{cash(row.mrrCents)}</td></tr>
      {/each}
    </tbody>
  </table></div>

  <h2>New subscriptions</h2>
  <BarsLine points={billing.movement.map((point) => ({ day: point.day, value: point.created }))} label="New subscriptions per day" valueName="New" />

  <h2>Cancelled</h2>
  <BarsLine points={billing.movement.map((point) => ({ day: point.day, value: point.cancelled }))} label="Cancelled subscriptions per day" valueName="Cancelled" />

  <h2>Churned</h2>
  <BarsLine points={billing.movement.map((point) => ({ day: point.day, value: point.churned }))} label="Churned subscriptions per day" valueName="Churned" />
  <p class="note">Churned: ended because a payment failed. Cancelled: ended any other way.</p>

  <h2>Trials</h2>
  <div class="scroll"><table>
    <thead><tr><th>Started</th><th>Ended</th><th>Converted</th><th>Conversion</th></tr></thead>
    <tbody><tr><td>{billing.trials.started}</td><td>{billing.trials.ended}</td><td>{billing.trials.converted}</td><td>{billing.trials.conversionPercent}%</td></tr></tbody>
  </table></div>
  <p class="note">All time. Converted: the trial ended and the subscription kept going.</p>

  <h2>Failed payments and refunds</h2>
  <div class="scroll"><table>
    <thead><tr><th></th><th>Count</th><th>Amount</th></tr></thead>
    <tbody>
      <tr><td>Failed payments</td><td>{billing.failed.count}</td><td>{cash(billing.failed.cents)}</td></tr>
      <tr><td>Refunds</td><td>{billing.refunded.count}</td><td>{cash(billing.refunded.cents)}</td></tr>
    </tbody>
  </table></div>
{:else}
  <p class="empty">Couldn't read Stripe.</p>
{/if}
{/await}
