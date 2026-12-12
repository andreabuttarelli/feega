<script lang="ts">
  import type { Browser, SignInView } from '../messages';
  import BrowserIcon from './BrowserIcon.svelte';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { BROWSER_LABEL, DialogKind, headingOf, needsAccess, problemText } from './sign-in-view';

  type Props = { sign: SignInView; kind: DialogKind; onsync: (browser: Browser) => void; onskip: () => void; onaccess: () => void };

  let { sign, kind, onsync, onskip, onaccess }: Props = $props();

  const heading = $derived(headingOf(sign, kind));
</script>

<Dialog label={heading} testid="sign-in-dialog" size={DialogSize.Small} onescape={onskip} onclose={onskip}>
  <h2 data-testid="sign-in-heading">{heading}</h2>
  <p>Feega copies only the cookies of this app's own address, keeps them in memory, and sends them to the app. Nothing leaves your machine. If macOS asks for your Keychain, choose Always Allow so it asks only once.</p>
  <div class="choices">
    {#each sign.installed as browser (browser)}
      <button type="button" class="browser" data-testid="sign-in-choice" data-browser={browser} onclick={() => onsync(browser)}><BrowserIcon {browser} size={16} />{BROWSER_LABEL[browser]}</button>
    {/each}
  </div>
  {#if sign.problem}
    <p class="problem" data-testid="sign-in-problem">{problemText(sign.problem)}</p>
    {#if needsAccess(sign)}<button type="button" class="access" data-testid="sign-in-access" onclick={onaccess}>Open Full Disk Access settings</button>{/if}
  {/if}
  <footer>
    <button type="button" class="later" data-testid="sign-in-skip" onclick={onskip}>Not now</button>
  </footer>
</Dialog>

<style>
  h2 {
    margin: 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  p {
    margin: 0;
    color: var(--ui-text-2, var(--ui-text));
  }

  .problem {
    color: var(--ui-text);
  }

  .choices {
    flex-wrap: wrap;
  }

  .choices,
  footer {
    display: flex;
    gap: var(--ui-space-3);
  }

  footer {
    justify-content: flex-end;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: var(--ui-space-2);
    height: 30px;
    padding: 0 var(--ui-space-4);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .browser {
    background: var(--ui-text);
    color: var(--ui-panel);
    font-weight: 500;
  }

  button:hover {
    filter: brightness(1.1);
  }
</style>
