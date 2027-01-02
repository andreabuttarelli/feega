<script lang="ts">
  import Skin from './Skin.svelte';
  import InboxMessage from '../../../../../../inspect/src/webview/InboxMessage.svelte';
  import { InboxAct } from '../../../../../../inspect/src/webview/inbox-item';
  import type { InboxEntry } from '../../../../../../inspect/src/webview/inbox-entries.svelte';

  const ANSWERED = new Set([InboxAct.Yes, InboxAct.No, InboxAct.Later]);
  const MINUTE_MS = 60_000;

  const REQUESTS = [
    { id: 'download-cta', agent: 'Designer', title: 'Move the download button above the fold', body: 'Pin the main macOS button to the first screen and detect Apple Silicon.' },
    { id: 'changelog-guard', agent: 'Developer', title: 'Keep the changelog up when a tag is empty', body: 'A release without notes breaks the page today. This shows the date instead.' },
    { id: 'pricing-cta', agent: 'Designer', title: 'Raise contrast on the Pro button', body: 'The outlined button is hard to see. This one matches the main button of the page.' }
  ];

  const drafts = $state<Record<string, string>>({});
  let at = $state(0);
  let replies = $state(0);

  const entry = $derived<InboxEntry>({ ...REQUESTS[at % REQUESTS.length], id: `${REQUESTS[at % REQUESTS.length].id}-${at}`, key: 'demo', project: 'landing', chat: null, at: Date.now() - 4 * MINUTE_MS, yes: 'Approve', answers: [], sure: false, undoes: [], seen: true, later: false, busy: false, failure: null, replies, tries: 0 });

  function act(next: InboxAct) {
    if (next === InboxAct.Reply) {
      replies += 1;
    }
    if (ANSWERED.has(next)) {
      at += 1;
    }
  }
</script>

<div class="inbox" aria-label="agent inbox">
  <Skin>
    <section>
      {#key entry.id}<InboxMessage {entry} {drafts} onact={act} />{/key}
    </section>
  </Skin>
</div>

<style>
  .inbox {
    width: min(440px, 100%);
    height: 380px;
    overflow: hidden;
    border-radius: 26px;
    box-shadow: 0 28px 72px rgba(0, 0, 0, 0.55);
  }

  section {
    flex: 1;
    min-width: 0;
    background: var(--ui-panel);
    color: var(--ui-text);
  }

  .inbox :global(:is([data-testid='inbox-open-chat'], [data-testid='inbox-never'])) {
    display: none;
  }
</style>
