<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Lock from '@lucide/svelte/icons/lock';
  import type { Browser, SignInView } from '../messages';
  import BrowserIcon from './BrowserIcon.svelte';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { BROWSER_LABEL, DialogKind, headingOf, needsAccess, problemText, Product, retryOf } from './sign-in-view';
  import { desktopShell } from './host';

  type Props = { sign: SignInView; kind: DialogKind; onsync: (browser: Browser) => void; onskip: () => void; onaccess: () => void; onopen: (browser: Browser) => void };

  const ICON_SIZE = 28;

  let { sign, kind, onsync, onskip, onaccess, onopen }: Props = $props();

  const heading = $derived(headingOf(sign, kind));
  const retry = $derived(retryOf(sign));
  const product = desktopShell ? Product.Desktop : Product.Editor;
</script>

<Dialog label={heading} testid="sign-in-dialog" size={DialogSize.Small} onescape={onskip} onclose={onskip}>
  <header>
    <h2 data-testid="sign-in-heading">{heading}</h2>
    <p>Feega copies only this app's cookies, keeps them in memory and sends them to the app. Nothing leaves your computer.</p>
  </header>
  <div class="rows">
    {#each sign.installed as browser (browser)}
      <button type="button" class="row" data-testid="sign-in-choice" data-browser={browser} data-busy={sign.busy === browser} disabled={sign.busy !== null} onclick={() => onsync(browser)}>
        <BrowserIcon {browser} src={sign.icons[browser]} size={ICON_SIZE} />
        <span class="name">{BROWSER_LABEL[browser]}</span>
        {#if sign.defaultBrowser === browser}<span class="tag" data-testid="sign-in-default">Default</span>{/if}
        {#if sign.busy === browser}<span class="tag" data-testid="sign-in-busy">Reading</span>{/if}
        <ChevronRight size={16} class="go" />
      </button>
    {/each}
  </div>
  {#if sign.problem}
    <div class="issue">
      <p class="problem" data-testid="sign-in-problem">{problemText(sign.problem, product)}</p>
      {#if needsAccess(sign)}<button type="button" class="access" data-testid="sign-in-access" onclick={onaccess}>Open Full Disk Access settings</button>{/if}
    </div>
  {/if}
  {#if retry}
    <div class="retry">
      <button type="button" class="access" data-testid="sign-in-open-app" onclick={() => onopen(retry.browser)}>Open {retry.origin?.replace(/^https?:\/\//, '') ?? 'your app'} in {BROWSER_LABEL[retry.browser]}</button>
      <button type="button" class="access" data-testid="sign-in-retry" disabled={sign.busy !== null} onclick={() => onsync(retry.browser)}>I signed in, sync</button>
    </div>
  {/if}
  <footer>
    <p class="footnote" data-testid="sign-in-footnote"><Lock size={12} />If macOS asks for your Keychain, choose Always Allow so it asks only once.</p>
    <button type="button" class="later" data-testid="sign-in-skip" onclick={onskip}>Not now</button>
  </footer>
</Dialog>

<style>
  header {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-lg, 16px);
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  p {
    margin: 0;
    color: var(--ui-text-2, var(--ui-text));
    line-height: 1.45;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0 calc(var(--ui-space-3) * -1);
  }

  .row {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
    width: 100%;
    height: 48px;
    padding: 0 var(--ui-space-3);
    border: 0;
    border-radius: var(--ui-radius-md);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:hover,
  .row:focus-visible {
    background: var(--ui-input);
    outline: none;
  }

  .name {
    font-size: var(--ui-text-md, 14px);
    font-weight: 500;
  }

  .tag {
    padding: 1px 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2, var(--ui-text));
    font-size: var(--ui-text-xs);
  }

  .row:hover .tag {
    background: var(--ui-panel);
  }

  .row :global(.go) {
    margin-left: auto;
    color: var(--ui-text-2, var(--ui-text));
    opacity: 0.6;
  }

  .row:hover :global(.go) {
    opacity: 1;
  }

  .issue {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--ui-space-2);
  }

  .retry {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ui-space-2);
  }

  .problem {
    color: var(--ui-text);
  }

  footer {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--ui-space-4);
  }

  .footnote {
    display: flex;
    align-items: flex-start;
    gap: var(--ui-space-2);
    max-width: 280px;
    font-size: var(--ui-text-xs);
  }

  .footnote :global(svg) {
    flex: none;
    margin-top: 2px;
  }

  .later,
  .access {
    padding: var(--ui-space-1) var(--ui-space-3);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2, var(--ui-text));
    font: inherit;
    cursor: pointer;
  }

  .access {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .later:hover {
    color: var(--ui-text);
    background: var(--ui-input);
  }
</style>
