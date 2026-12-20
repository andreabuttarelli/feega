<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import Ui from './Ui.svelte';

  const SENTENCE = 'make the button bigger and blue'.split(' ');
  const WORD_MS = 520;
  const HOLD_MS = 1800;

  let Talk = $state.raw<Component<any> | null>(null);

  onMount(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;

    (async () => {
      const [{ dictation }, { talk }, { live, clearLive }, { DictationState, TalkState }, button] = await Promise.all([
        import('../../../../../../inspect/src/webview/dictation.svelte'),
        import('../../../../../../inspect/src/webview/talk.svelte'),
        import('../../../../../../inspect/src/webview/live-text.svelte'),
        import('../../../../../../inspect/src/messages'),
        import('../../../../../../inspect/src/webview/TalkButton.svelte')
      ]);

      dictation.state = DictationState.Ready;
      talk.state = TalkState.Recording;
      Talk = button.default;

      let heard = 0;
      const step = () => {
        if (stopped) {
          return;
        }

        heard = heard === SENTENCE.length ? 0 : heard + 1;
        live.text = SENTENCE.slice(0, heard).join(' ');
        live.final = false;
        heard === 0 && clearLive();
        timer = setTimeout(step, heard === SENTENCE.length ? HOLD_MS : WORD_MS);
      };

      step();
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  });
</script>

<div class="slot">
  <Ui>
    <div class="bar">
      {#if Talk}
        <Talk tohost={() => undefined} ask={async () => undefined} />
      {/if}
    </div>
  </Ui>
</div>

<style>
  .slot {
    display: grid;
    min-height: 150px;
  }

  .bar {
    display: grid;
    place-items: center;
    height: 100%;
    min-height: 150px;
    padding: 26px 12px 0;
    box-sizing: border-box;
  }
</style>
