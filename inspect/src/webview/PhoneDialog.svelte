<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { PhoneState, type PhoneRow } from '../host/phone-port';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { BROWSERS_WORDS, CODE_LIFE_MS, CONNECTED_WORDS, PHONE_WORDS, countdownOf, seenLine } from './phone-view';
  import { faceQrOf } from './share-qr';

  export type PhoneDialogProps = {
    phase: PhoneState;
    link: string | undefined;
    phones: PhoneRow[];
    onshow: () => void;
    onremove: (id: string) => void;
    onbrowsersoff: () => void;
    onsignin: () => void;
    onclose: () => void;
  };

  let { phase, link, phones, onshow, onremove, onbrowsersoff, onsignin, onclose }: PhoneDialogProps = $props();

  const TICK_MS = 1000;

  let now = $state(Date.now());
  let shownAt = $state(Date.now());
  let baseline = $state<number | null>(null);
  let asked = $state(false);

  const qr = $derived(link ? faceQrOf(link) : null);
  const left = $derived(CODE_LIFE_MS - (now - shownAt));
  const connected = $derived(baseline !== null && phones.length > baseline);

  $effect(() => {
    link;
    asked = false;
    shownAt = Date.now();
    now = shownAt;
  });

  $effect(() => {
    if (link && baseline === null) {
      baseline = phones.length;
    }
  });

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), TICK_MS);

    return () => clearInterval(timer);
  });

  $effect(() => {
    if (link && !connected && left <= 0 && !asked) {
      asked = true;
      onshow();
    }
  });
</script>

<Dialog label="Your phone" testid="phone-dialog" size={DialogSize.Small} onescape={onclose} onclose={onclose}>
  <div class="card" data-state={connected ? 'connected' : phase}>
    <button type="button" class="x" aria-label="Close" data-testid="phone-close" onclick={onclose}><X size={16} /></button>

    {#if connected}
      <div class="face big" aria-hidden="true"><i></i><i></i></div>
      <h2 class="mid" data-testid="phone-connected">iPhone connected</h2>
      <p class="mid">{CONNECTED_WORDS}</p>
      <button type="button" class="go" data-testid="phone-done" onclick={onclose}>done</button>
    {:else}
      <h2>your phone</h2>
      <p data-testid="phone-note">{PHONE_WORDS[phase]}</p>

      {#if phase === PhoneState.SignIn}
        <button type="button" class="go" data-testid="phone-signin" onclick={onsignin}>sign in</button>
      {:else if phase === PhoneState.Off || phase === PhoneState.Unavailable}
        <button type="button" class="go" data-testid="phone-on" onclick={onshow}>turn on</button>
      {:else if qr}
        <figure class="qr" data-testid="share-qr">
          <svg viewBox="0 0 {qr.size} {qr.size}" role="img" aria-label="QR code to connect your phone">
            {#each qr.cells as cell (`${cell.x}:${cell.y}`)}<rect x={cell.x + 0.03} y={cell.y + 0.03} width="0.94" height="0.94" rx="0.25" />{/each}
            <circle cx={qr.face.cx} cy={qr.face.cy} r={qr.face.r} fill="#1f5eff" />
            <rect x={qr.face.cx - qr.face.r * 0.46} y={qr.face.cy - qr.face.r * 0.3} width={qr.face.r * 0.22} height={qr.face.r * 0.5} rx={qr.face.r * 0.11} fill="#fff" />
            <rect x={qr.face.cx + qr.face.r * 0.24} y={qr.face.cy - qr.face.r * 0.3} width={qr.face.r * 0.22} height={qr.face.r * 0.5} rx={qr.face.r * 0.11} fill="#fff" />
          </svg>
        </figure>
        <p class="when" data-testid="phone-when">works once · new code in <b>{countdownOf(left)}</b></p>

        <div class="list">
          {#each phones as phone (phone.id)}
            {@const seen = seenLine(phone.lastUsedAt, now)}
            <div class="row" data-testid="phone-row">
              {#if seen.live}<i class="dot"></i>{/if}
              <span>{phone.name}<small>{seen.text}</small></span>
              <button type="button" class="pill" data-testid="phone-remove" onclick={() => onremove(phone.id)}>remove</button>
            </div>
          {/each}
          <div class="row" data-testid="phone-browsers">
            <span>phone browsers<small data-testid="phone-browsers-note">{BROWSERS_WORDS}</small></span>
            <button type="button" class="pill" data-testid="phone-browsers-off" onclick={onbrowsersoff}>sign out</button>
          </div>
        </div>
      {/if}
    {/if}
  </div>
</Dialog>

<style>
  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    padding: 10px;
    color: #f1efe9;
    font-family: 'BDO Grotesk', var(--ui-font, system-ui), sans-serif;
    font-size: 15px;
    line-height: 1.4;
  }

  h2 {
    margin: 0;
    font-size: 32px;
    font-weight: 500;
    line-height: 1.02;
    letter-spacing: -0.045em;
  }

  p {
    margin: 10px 0 0;
    color: #a09b92;
  }

  .mid {
    text-align: center;
  }

  .x {
    position: absolute;
    top: 0;
    right: 0;
    display: grid;
    width: 36px;
    height: 36px;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: #262626;
    color: #a09b92;
    cursor: pointer;
  }

  .qr {
    display: block;
    width: 260px;
    height: 260px;
    margin: 24px auto 14px;
    padding: 20px;
    box-sizing: border-box;
    border-radius: 24px;
    background: #fff;
  }

  .qr svg {
    display: block;
    width: 100%;
    height: 100%;
    fill: #111;
  }

  .when {
    margin: 0;
    color: #8b877f;
    font-size: 14px;
    text-align: center;
  }

  .when b {
    color: #f1efe9;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }

  .list {
    margin-top: 22px;
    padding-top: 8px;
    border-top: 1px solid #2a2a2a;
  }

  .row {
    display: flex;
    gap: 12px;
    align-items: center;
    min-height: 52px;
  }

  .row span {
    flex: 1;
  }

  .row small {
    display: block;
    color: #8b877f;
    font-size: 13px;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #3ecf6e;
  }

  .pill {
    height: 32px;
    padding: 0 14px;
    border: 0;
    border-radius: 16px;
    background: #262626;
    color: #d8d4cb;
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }

  .go {
    height: 52px;
    margin-top: 26px;
    border: 0;
    border-radius: 26px;
    background: #ff5100;
    color: #fff;
    font: inherit;
    font-size: 16px;
    font-weight: 500;
    cursor: pointer;
  }

  .face {
    position: relative;
    width: 110px;
    height: 110px;
    margin: 44px auto 26px;
    border-radius: 50%;
    background: #1f5eff;
    box-shadow: 0 0 80px rgba(31, 94, 255, 0.35);
  }

  .face i {
    position: absolute;
    top: 38px;
    left: 37px;
    width: 13px;
    height: 24px;
    border-radius: 7px;
    background: #fff;
  }

  .face i + i {
    left: 60px;
  }
</style>
