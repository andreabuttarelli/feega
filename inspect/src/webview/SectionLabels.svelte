<script lang="ts">
  import type { LoginStep, SectionBox } from './flow-sections';

  type Props = { sections: SectionBox[]; login: LoginStep | null };

  let { sections, login }: Props = $props();
</script>

{#each sections as one (one.section)}
  <h2 class="section" style={`left:${one.x}px;top:${one.y - 300}px;width:${one.width}px`} data-testid="canvas-section" data-section={one.section}>{one.label}</h2>
{/each}

{#if login}
  <div class="login" style={`left:${login.from}px;top:${login.y}px;width:${login.to - login.from}px`} data-testid="canvas-login-step">
    <span class="step">{login.label}</span>
    <span class="line"></span>
    <span class="head"></span>
  </div>
{/if}

<style>
  .section {
    position: absolute;
    margin: 0;
    color: var(--ui-text);
    font-size: 96px;
    font-weight: 600;
    letter-spacing: -0.04em;
    line-height: 1;
    pointer-events: none;
  }

  .login {
    position: absolute;
    display: flex;
    align-items: center;
    height: 0;
    pointer-events: none;
  }

  .step {
    position: absolute;
    bottom: 24px;
    left: 0;
    width: 100%;
    color: var(--ui-text);
    font-size: 64px;
    font-weight: 600;
    letter-spacing: -0.03em;
    text-align: center;
  }

  .line {
    flex: 1;
    height: 8px;
    margin-left: 40px;
    background: var(--ui-text-2);
  }

  .head {
    width: 0;
    height: 0;
    margin-right: 40px;
    border-top: 28px solid transparent;
    border-bottom: 28px solid transparent;
    border-left: 48px solid var(--ui-text-2);
  }
</style>
