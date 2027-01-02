<script lang="ts">
  import { onMount } from 'svelte';
  import { deserialize } from '$app/forms';
  import { goto } from '$app/navigation';
  import { renderSVG } from 'uqr';
  import { IPHONE_APP_LINK, parsePhoneLink } from '../../../packages/share-protocol/src/phone-link';
  import { WaveMood } from '../../../packages/pixel-wave/src/wave';
  import { arrivalOf, Device, deviceOf } from '$lib/phone/arrival';
  import PixelFace from '$lib/phone/PixelFace.svelte';
  import { PhoneOutcome } from '$lib/phone/outcome';
  import { stash, type Computer } from '$lib/phone/stash';
  import { Screen, Way } from '$lib/phone/screens';
  import { Local, nounOf, TROUBLE_WORDS, type Trouble } from '$lib/phone/words';

  type Found = { name: string; platform: string | null; hostId: string; keyPrint: string };

  const COMMAND = 'npx feega pair';
  const CLOUD_PATH = '/app';
  const SCAN_INTERVAL_MS = 250;
  const STEPS: Record<Way, string[]> = {
    [Way.App]: ['Open <b>Feega</b> on your computer', 'Press <b>the phone</b> in the left bar', 'Scan the code you see'],
    [Way.Terminal]: ['In your project, run', 'Scan the code it shows']
  };

  let { data } = $props();

  let screen = $state(Screen.Intro);
  let way = $state(Way.App);
  let trouble = $state<Trouble | null>(null);
  let found = $state<Found | null>(null);
  let scanned = $state<Computer | null>(null);
  let scannedLink = $state('');
  let device = $state<Device | null>(null);
  let pasted = $state('');
  let copied = $state(false);
  let video = $state<HTMLVideoElement>();
  let stopCamera = () => undefined as void;

  const waiting = $derived(screen === Screen.Intro || screen === Screen.GetApp || screen === Screen.ScanWithPhone || screen === Screen.Busy || screen === Screen.Paste);

  const ask = async (computer: Computer) => {
    const body = new FormData();
    body.set('hostId', computer.hostId);
    body.set('keyPrint', computer.keyPrint);
    try {
      const reply = await fetch('?/open', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
      const result = deserialize(await reply.text());

      return result.type === 'success' || result.type === 'failure' ? (result.data as { outcome: PhoneOutcome; url?: string; name?: string; platform?: string | null }) : { outcome: PhoneOutcome.Unavailable };
    } catch {
      return { outcome: Local.Network as const };
    }
  };

  const connect = async (computer: Computer) => {
    stopCamera();
    trouble = null;
    screen = Screen.Busy;
    const answer = await ask(computer);
    if (answer.outcome !== PhoneOutcome.Ready) {
      trouble = answer.outcome as Trouble;
      screen = Screen.Intro;

      return;
    }

    stash.keepLast(computer);
    found = { ...computer, name: answer.name ?? 'Your computer', platform: answer.platform ?? null };
    screen = Screen.Done;
  };

  const open = async () => {
    if (!found) {
      return;
    }

    const answer = await ask(found);
    if (answer.outcome === PhoneOutcome.Ready && answer.url) {
      location.assign(answer.url);

      return;
    }

    trouble = answer.outcome as Trouble;
    screen = Screen.Intro;
  };

  const linkOf = (text: string) => {
    const parsed = parsePhoneLink(text);

    return parsed ? { hostId: parsed.hostId, keyPrint: parsed.keyPrint } : null;
  };

  const usePasted = () => {
    const computer = linkOf(pasted);
    if (!computer) {
      trouble = Local.NotALink;

      return;
    }

    void begin(computer);
  };

  const begin = async (computer: Computer) => {
    if (data.signedIn) {
      return connect(computer);
    }

    stash.keepPending(computer);
    await goto(data.loginPath);
  };

  const scan = async () => {
    trouble = null;
    const Detector = (globalThis as { BarcodeDetector?: new (options: { formats: string[] }) => { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      trouble = Local.NoCamera;

      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    } catch {
      trouble = Local.NoCamera;

      return;
    }

    screen = Screen.Scan;
    await Promise.resolve();
    if (!video) {
      stream.getTracks().forEach((track) => track.stop());

      return;
    }

    video.srcObject = stream;
    await video.play().catch(() => undefined);
    const detector = new Detector({ formats: ['qr_code'] });
    const timer = setInterval(async () => {
      const codes = video ? await detector.detect(video).catch(() => []) : [];
      const computer = codes.map((code) => linkOf(code.rawValue)).find(Boolean);
      computer && void begin(computer);
    }, SCAN_INTERVAL_MS);
    stopCamera = () => {
      clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      stopCamera = () => undefined;
    };
  };

  const back = () => {
    stopCamera();
    trouble = null;
    screen = Screen.Intro;
  };

  const leaveApp = () => {
    if (scanned) {
      void begin(scanned);

      return;
    }

    screen = Screen.Intro;
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(COMMAND);
      copied = true;
      setTimeout(() => (copied = false), 1500);
    } catch {
      copied = false;
    }
  };

  onMount(() => {
    const opened = location.href;
    const fromFragment = linkOf(opened);
    device = deviceOf(navigator.userAgent, navigator.maxTouchPoints);
    history.replaceState(null, '', location.pathname);
    const arrival = arrivalOf({ device, scanned: fromFragment, pending: stash.pending(), last: stash.last(), signedIn: data.signedIn });
    stash.keepPending(null);
    if (arrival?.screen === Screen.Busy && arrival.computer) {
      void begin(arrival.computer);
    } else if (arrival) {
      scanned = arrival.computer;
      scannedLink = opened;
      screen = arrival.screen;
    }

    return () => stopCamera();
  });
</script>

<svelte:head>
  <title>Use your computer · Feega</title>
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
</svelte:head>

<main class="pair" class:scanning={screen === Screen.Scan}>
  {#if screen === Screen.Scan}
    <!-- svelte-ignore a11y_media_has_caption -->
    <video bind:this={video} class="camera" playsinline muted></video>
    <div class="frame"></div>
  {:else}
    {#key waiting}
      <PixelFace mood={waiting ? WaveMood.Waiting : WaveMood.Done} lifted={trouble !== null || screen === Screen.ScanWithPhone} />
    {/key}
  {/if}

  <a class="back" href={CLOUD_PATH} aria-label="Back" onclick={screen === Screen.Intro ? undefined : (event) => (event.preventDefault(), back())}>
    <svg width="20" height="20" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
  </a>

  <section class="bottom">
    {#if screen === Screen.GetApp}
      <h1>get the app</h1>
      <p class="lead">Install Feega on your iPhone, then scan the code on your computer again. Android is coming.</p>
      <a class="go" href={IPHONE_APP_LINK} rel="noreferrer">get it on TestFlight</a>
      <button class="quiet" type="button" onclick={leaveApp}>continue in this browser</button>
    {:else if screen === Screen.ScanWithPhone && scanned}
      <h1>scan this with your iPhone</h1>
      <p class="lead">Use the camera. No app yet? The page it opens has TestFlight.</p>
      <div class="code" role="img" aria-label="QR code to open this link on your iPhone">{@html renderSVG(scannedLink, { border: 2 })}</div>
      <a class="go" href={IPHONE_APP_LINK} rel="noreferrer">get it on TestFlight</a>
      <button class="quiet" type="button" onclick={() => scanned && begin(scanned)}>continue in this browser</button>
    {:else if screen === Screen.Intro && device === Device.Computer}
      <h1>use your iPhone</h1>
      <p class="lead">Open Feega on your computer and press the phone icon in the sidebar. Scan the code with your iPhone camera.</p>
      {#if trouble}<p class="trouble" role="alert">{TROUBLE_WORDS[trouble]}</p>{/if}
      <a class="go" href={CLOUD_PATH}>work in Cloud</a>
    {:else if screen === Screen.Scan}
      <h1>point at the code</h1>
      <p class="lead">It's on your computer's screen. It works once, for two minutes.</p>
      <button class="quiet" type="button" onclick={() => (screen = Screen.Paste)}>paste a link instead</button>
    {:else if screen === Screen.Done && found}
      <h1>you're connected</h1>
      <p class="lead">This phone now opens what's on your computer, from anywhere.</p>
      <button class="row" type="button" onclick={open}>
        <span class="square"></span>
        <span class="who">{found.name}<small>open now on your {nounOf(found.platform)}</small></span>
        <svg width="18" height="18" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg>
      </button>
      <button class="go" type="button" onclick={open}>open {found.name}</button>
    {:else if screen === Screen.Paste}
      <h1>paste the link</h1>
      <p class="lead">Copy the whole link your computer shows.</p>
      <input class="field" bind:value={pasted} placeholder="https://oh.feega.app/pair#…" autocapitalize="none" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Paste the link" />
      {#if trouble}<p class="trouble" role="alert">{TROUBLE_WORDS[trouble]}</p>{/if}
      <button class="go" type="button" onclick={usePasted} disabled={!pasted.trim()}>connect</button>
      <button class="quiet" type="button" onclick={back}>scan the code instead</button>
    {:else if device}
      <h1>{screen === Screen.Busy ? 'connecting' : 'use your computer'}</h1>
      {#if screen === Screen.Busy}
        <p class="lead">Looking for your computer…</p>
      {:else}
        <div class="tabs">
          <button type="button" aria-pressed={way === Way.App} class:on={way === Way.App} onclick={() => (way = Way.App)}>Feega app</button>
          <button type="button" aria-pressed={way === Way.Terminal} class:on={way === Way.Terminal} onclick={() => (way = Way.Terminal)}>terminal</button>
        </div>
        <ol>
          {#each STEPS[way] as step, index (step)}
            <li><em>{index + 1}</em><span>{@html step}</span></li>
            {#if way === Way.Terminal && index === 0}
              <li class="cmd"><code>{COMMAND}</code><button type="button" aria-label={copied ? 'Copied' : 'Copy the command'} onclick={copy}><svg width="18" height="18" viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="3" /><path d="M5 15V7a3 3 0 0 1 3-3h7" /></svg></button></li>
            {/if}
          {/each}
        </ol>
        {#if trouble}<p class="trouble" role="alert">{TROUBLE_WORDS[trouble]}</p>{/if}
        <button class="go" type="button" onclick={scan}>
          <svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9h2v2H9zM13.5 13.5H15V15" /></svg>
          scan the code
        </button>
        <a class="quiet" href={CLOUD_PATH}>or work in Cloud</a>
      {/if}
    {/if}
  </section>
</main>

<style>
  .pair {
    --paper: #f1efe9;
    --muted: #8b877f;
    --soft: #a09b92;
    --faint: #6d6961;
    position: relative;
    min-height: 100dvh;
    overflow: hidden;
    background: #0b0b0b;
    color: var(--paper);
    font: 400 16px/1.4 'BDO Grotesk', system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  .pair :global(svg) {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.9;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .back {
    position: absolute;
    z-index: 3;
    top: calc(env(safe-area-inset-top, 0px) + 12px);
    left: 14px;
    display: grid;
    width: 44px;
    height: 44px;
    place-items: center;
    border-radius: 50%;
    background: #1b1b1b;
    color: var(--paper);
  }

  .bottom {
    position: absolute;
    z-index: 2;
    right: 24px;
    bottom: calc(env(safe-area-inset-bottom, 0px) + 34px);
    left: 24px;
    max-width: 342px;
    margin: 0 auto;
  }

  .pair:not(.scanning) .bottom::before {
    position: absolute;
    z-index: -1;
    top: -56px;
    bottom: -100px;
    left: 50%;
    width: 100vw;
    background: linear-gradient(transparent, #0b0b0b 56px);
    content: '';
    transform: translateX(-50%);
  }

  h1 {
    margin: 0;
    font-family: inherit;
    font-weight: 500;
    font-size: 40px;
    line-height: 1;
    letter-spacing: -0.045em;
    text-align: center;
  }

  .lead {
    margin: 12px auto 26px;
    max-width: 300px;
    color: var(--soft);
    font-size: 17px;
    text-align: center;
  }

  .tabs {
    display: grid;
    width: 232px;
    height: 44px;
    margin: 20px auto 22px;
    padding: 4px;
    grid-template-columns: 1fr 1fr;
    border-radius: 22px;
    background: #191919;
  }

  .tabs button {
    border: 0;
    padding: 0;
    border-radius: 18px;
    background: none;
    color: var(--muted);
    font: inherit;
    font-size: 15.5px;
    white-space: nowrap;
  }

  .tabs .on {
    background: #343434;
    color: var(--paper);
  }

  ol {
    width: 300px;
    min-height: 138px;
    margin: 0 auto;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    margin-bottom: 14px;
    gap: 16px;
    align-items: baseline;
    color: var(--soft);
    font-size: 17px;
  }

  li em {
    width: 10px;
    color: var(--faint);
    font: 400 13px 'Fragment Mono', ui-monospace, monospace;
  }

  li :global(b) {
    color: var(--paper);
    font-weight: 500;
  }

  .cmd {
    justify-content: space-between;
    align-items: center;
    height: 48px;
    margin: -2px 0 14px 26px;
    padding: 0 14px;
    border: 1px solid #2b2b2b;
    border-radius: 14px;
    background: #161616;
    color: var(--paper);
  }

  .cmd code {
    font: 400 15px 'Fragment Mono', ui-monospace, monospace;
  }

  .cmd button {
    border: 0;
    background: none;
    color: var(--muted);
  }

  .go {
    display: flex;
    width: 100%;
    height: 58px;
    gap: 10px;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 29px;
    background: #ff5100;
    color: #fff;
    font: inherit;
    font-weight: 500;
    font-size: 18px;
    text-decoration: none;
  }

  .go:disabled {
    opacity: 0.5;
  }

  .quiet {
    display: block;
    margin: 17px auto 0;
    border: 0;
    background: none;
    color: var(--muted);
    font: inherit;
    font-size: 15.5px;
    text-align: center;
    text-decoration: none;
  }

  .trouble {
    margin: 0 0 14px;
    color: #ffb199;
    font-size: 15px;
    text-align: center;
  }

  .field {
    width: 100%;
    height: 52px;
    margin-bottom: 14px;
    padding: 0 16px;
    border: 1px solid #2b2b2b;
    border-radius: 16px;
    background: #161616;
    color: var(--paper);
    font: 400 15px 'Fragment Mono', ui-monospace, monospace;
  }

  .row {
    display: flex;
    width: 100%;
    margin-bottom: 10px;
    padding: 14px 16px;
    gap: 14px;
    align-items: center;
    border: 0;
    border-radius: 20px;
    background: #171717;
    color: var(--paper);
    font: inherit;
    text-align: left;
  }

  .row .who {
    flex: 1;
    line-height: 1.25;
  }

  .row small {
    display: block;
    color: var(--muted);
    font-size: 14px;
  }

  .row svg {
    color: var(--muted);
  }

  .square {
    flex: none;
    width: 46px;
    height: 46px;
    border-radius: 13px;
    background: #fbf8f2;
  }

  .square::after {
    display: block;
    width: 26px;
    height: 8px;
    margin: 14px 0 0 10px;
    border-radius: 4px;
    background: #1f5eff;
    content: '';
  }

  .row + .go {
    margin-top: 20px;
  }

  .code {
    width: 200px;
    margin: 0 auto 20px;
    overflow: hidden;
    border-radius: 16px;
    background: #fff;
  }

  .code :global(svg) {
    display: block;
    width: 100%;
    fill: initial;
    stroke: none;
  }

  @media (min-width: 600px) {
    .pair :global(canvas) {
      mask-image: radial-gradient(closest-side, #000 55%, transparent);
    }
  }

  .camera {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    background: radial-gradient(circle at 50% 38%, #2c2c2c, #0b0b0b 75%);
  }

  .frame {
    position: absolute;
    top: 190px;
    left: 50%;
    width: 260px;
    height: 260px;
    border-radius: 34px;
    box-shadow: 0 0 0 900px rgba(8, 8, 8, 0.62);
    outline: 3px solid #ff5100;
    outline-offset: 6px;
    transform: translateX(-50%);
  }
</style>
