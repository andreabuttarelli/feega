<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import Ui from './Ui.svelte';
  import Backdrop from '../Backdrop.svelte';
  import { Scene } from '../../home/dither';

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

<div class="talk-stage">
  <div class="pixel" aria-hidden="true"><Backdrop scene={Scene.Rings} /></div>

  <div class="zoom-bar">
    <Ui>
      <div class="strip">
        {#if Talk}
          <Talk tohost={() => undefined} ask={async () => undefined} />
        {/if}
        <span class="ask"><Sparkles size={12} />Ask</span>
        <span class="sep" aria-hidden="true"></span>
        <span class="ico" aria-hidden="true"><Undo2 size={12} /></span>
      </div>
    </Ui>
  </div>
</div>

<style>
  .talk-stage {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 224px;
    padding: 20px 16px;
    overflow: hidden;
    background-image: radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px);
    background-size: 18px 18px;
  }

  .pixel {
    position: absolute;
    inset: 0;
    opacity: 0.48;
    pointer-events: none;
  }

  .pixel::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(to bottom, #111 0%, rgba(17, 17, 17, 0.25) 55%, rgba(17, 17, 17, 0.72) 100%);
  }

  .zoom-bar {
    position: relative;
    z-index: 1;
    transform: scale(1.26);
    transform-origin: center;
  }

  .zoom-bar :global(.rui) {
    background: transparent;
    box-shadow: none;
    overflow: visible;
  }

  .strip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px 6px 7px;
    border-radius: 999px;
    background: #1f1f1f;
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.62);
    white-space: nowrap;
  }

  .ask {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 26px;
    padding: 0 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.07);
    color: var(--site-ink);
    font-size: 11px;
    font-weight: 500;
  }

  .sep {
    width: 1px;
    height: 15px;
    background: rgba(255, 255, 255, 0.12);
  }

  .ico {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    color: rgba(240, 238, 233, 0.45);
  }
</style>
