<script lang="ts">
  type Props = { on: boolean };

  let { on }: Props = $props();
</script>

<span class="track" class:on aria-hidden="true"><span class="thumb"></span></span>

<style>
  .track {
    position: relative;
    flex: none;
    width: calc(var(--sh-switch) * 1.64);
    height: var(--sh-switch);
    border-radius: 11px;
    background: #3a3a3a;
    transition: background 120ms;
  }

  .track.on {
    background: var(--ui-accent);
  }

  .thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: calc(var(--sh-switch) - 6px);
    height: calc(var(--sh-switch) - 6px);
    border-radius: 50%;
    background: #fff;
    transition: transform 120ms;
  }

  .track.on .thumb {
    transform: translateX(calc(var(--sh-switch) * 0.64));
  }
</style>
