<script lang="ts">
  import CountRing from './CountRing.svelte';

  const SAMPLE_SCORE = 41;

  const PINS = [
    { id: 'gradient', label: 'purple gradient', x: 12, y: 24 },
    { id: 'leading', label: 'heading leading left at default', x: 52, y: 55 },
    { id: 'cards', label: 'three identical feature cards', x: 36, y: 66 },
    { id: 'footer', label: 'footer without legal links', x: 6, y: 92 }
  ] as const;
</script>

<div class="stage">
  <div class="browser" role="img" aria-label="A sample landing page with four design problems pinned on it">
    <div class="chrome"><i></i><i></i><i></i><span>sample-studio.com</span></div>
    <div class="page">
      <nav><b>lumen</b><span>product</span><span>pricing</span><span>docs</span><em>get started</em></nav>
      <header>
        <p class="badge">New: AI-powered</p>
        <h3>Supercharge your workflow with next-gen tools</h3>
        <p class="sub">Unlock the power of seamless collaboration.</p>
        <span class="cta">Get started →</span>
      </header>
      <div class="cards"><div><i></i><b>Fast</b><u></u></div><div><i></i><b>Secure</b><u></u></div><div><i></i><b>Simple</b><u></u></div></div>
      <footer>© 2026 Lumen</footer>
    </div>
    {#each PINS as pin (pin.id)}
      <span class="pin" style:left="{pin.x}%" style:top="{pin.y}%"><i></i><span>{pin.label}</span></span>
    {/each}
  </div>
  <div class="dial"><CountRing score={SAMPLE_SCORE} size={168} /></div>
</div>

<style>
  .stage {
    position: relative;
    width: 100%;
    max-width: 880px;
    margin: 0 auto;
  }

  .browser {
    position: relative;
    overflow: hidden;
    border-radius: 14px;
    background: #fff;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.12), 0 40px 80px rgb(0 0 0 / 0.6);
    text-align: left;
  }

  .chrome {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 10px 14px;
    background: #17181c;
  }

  .chrome i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: #3a3d45;
  }

  .chrome span {
    margin-left: 12px;
    color: rgb(255 255 255 / 0.5);
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
  }

  .page {
    min-height: 420px;
    color: #1b1b2f;
    font-family: Georgia, 'Times New Roman', serif;
  }

  nav {
    display: flex;
    align-items: center;
    gap: 22px;
    padding: 14px 28px;
    font-size: 13px;
  }

  nav b {
    margin-right: auto;
    font-size: 16px;
  }

  nav em {
    padding: 6px 12px;
    border-radius: 8px;
    background: #6d4aff;
    color: #fff;
    font-style: normal;
  }

  header {
    padding: 44px 28px 36px;
    background: linear-gradient(135deg, #6d4aff, #b14cf0);
    color: #fff;
    text-align: center;
  }

  .badge {
    display: inline-block;
    margin: 0 0 14px;
    padding: 4px 12px;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.2);
    font-size: 12px;
  }

  h3 {
    max-width: 520px;
    margin: 0 auto;
    font-size: 36px;
    line-height: 1.5;
    font-weight: 700;
  }

  .sub {
    margin: 14px 0 20px;
    opacity: 0.85;
    font-size: 15px;
  }

  .cta {
    display: inline-block;
    padding: 9px 18px;
    border-radius: 10px;
    background: #fff;
    color: #6d4aff;
    font-size: 14px;
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
    padding: 28px;
  }

  .cards div {
    display: grid;
    gap: 8px;
    padding: 16px;
    border-radius: 14px;
    background: #f4f2ff;
    box-shadow: 0 6px 18px rgb(109 74 255 / 0.12);
  }

  .cards i {
    width: 30px;
    height: 30px;
    border-radius: 8px;
    background: #d9d0ff;
  }

  .cards u {
    height: 8px;
    border-radius: 4px;
    background: #ddd8f0;
  }

  footer {
    padding: 18px 28px;
    background: #1b1b2f;
    color: rgb(255 255 255 / 0.6);
    font-size: 12px;
  }

  .pin {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 8px;
    transform: translate(-6px, -6px);
  }

  .pin i {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #ff5100;
    box-shadow: 0 0 0 4px rgb(255 81 0 / 0.35);
    animation: pulse 2.4s ease-in-out infinite;
  }

  .pin span {
    padding: 3px 10px;
    border-radius: 999px;
    background: #0a0a0a;
    color: #fff;
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
    white-space: nowrap;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.15);
  }

  .dial {
    position: absolute;
    right: -20px;
    bottom: -36px;
  }

  @keyframes pulse {
    50% {
      box-shadow: 0 0 0 8px rgb(255 81 0 / 0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .pin i {
      animation: none;
    }
  }

  @media (max-width: 809.98px) {
    .page {
      min-height: 360px;
    }

    h3 {
      font-size: 24px;
    }

    .pin span {
      font-size: 10px;
    }

    .dial {
      right: -8px;
      bottom: -28px;
      transform: scale(0.75);
      transform-origin: bottom right;
    }

    nav span {
      display: none;
    }
  }
</style>
