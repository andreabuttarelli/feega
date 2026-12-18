<script lang="ts">
  import type { AnswerInput, ProfileView } from '../host/onboarding-profile';
  import ProfileQuestions from './ProfileQuestions.svelte';

  let { view, onanswer, onskip }: { view: ProfileView | null; onanswer: (answer: AnswerInput) => void; onskip: () => void } = $props();
</script>

{#if view?.ask}
  <section class="card" data-testid="profile-ask" aria-label="Tell us about you">
    <h2>Tell us about you</h2>
    <p>Two taps. We use them to show you the right place to start.</p>
    <ProfileQuestions {onanswer} {onskip} />
  </section>
{/if}

<style>
  .card {
    position: fixed;
    right: 16px;
    bottom: 16px;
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
