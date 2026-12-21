<script lang="ts">
  import type { AnswerInput, ProfileView } from '../host/onboarding-profile';
  import ProfileQuestions from './ProfileQuestions.svelte';

  const IDLE_MS = 2000;

  let { view, edited, editing = false, pointerAt = 0, onanswer, onskip }: { view: ProfileView | null; edited: boolean; editing?: boolean; pointerAt?: number; onanswer: (answer: AnswerInput) => void; onskip: () => void } = $props();

  let idle = $state(false);

  $effect(() => {
    const wanted = Boolean(view?.ask) && edited && !editing;
    pointerAt;
    idle = false;
    if (!wanted) {
      return;
    }

    const timer = setTimeout(() => (idle = true), IDLE_MS);

    return () => clearTimeout(timer);
  });
</script>

{#if view?.ask && edited && !editing && idle}
  <section class="card" data-testid="profile-ask" aria-label="Tell us about you">
    <h2>Tell us about you</h2>
    <p>Two taps. We use them to show you the right place to start.</p>
    <ProfileQuestions {onanswer} {onskip} />
  </section>
{/if}

<style>
  .card {
    position: fixed;
    left: 50%;
    bottom: 96px;
    transform: translateX(-50%);
    z-index: 40;
    box-sizing: border-box;
    width: 340px;
    max-width: calc(100vw - 32px);
    max-height: calc(100vh - 32px);
    overflow-y: auto;
    padding: 16px;
    border-radius: var(--ui-radius-lg, 12px);
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
  }
  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  p {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--ui-text-2);
  }
</style>
