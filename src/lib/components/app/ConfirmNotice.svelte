<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { Notice } from '$lib/components/ui/notice';
  import { Button } from '$lib/components/ui/button';
  import { PHASE_KEY, Phase, RESULT_PHASE } from './confirm-phase';

  let phase = $state(Phase.Idle);

  async function resend() {
    phase = Phase.Sending;
    try {
      const response = await fetch('/app/confirm-link', { method: 'POST' });
      const { result } = await response.json();
      phase = RESULT_PHASE[result] ?? Phase.Failed;
    } catch {
      phase = Phase.Failed;
    }
  }
</script>

<Notice>
  {$_('app.confirmEmailNotice')}
  {#if phase === Phase.Idle || phase === Phase.Failed}
    <Button variant="link" data-testid="confirm-resend" onclick={resend}>{$_('app.confirmResend')}</Button>
  {/if}
  {#if phase !== Phase.Idle}
    <span data-testid="confirm-phase" data-phase={phase}>{$_(PHASE_KEY[phase])}</span>
  {/if}
</Notice>
