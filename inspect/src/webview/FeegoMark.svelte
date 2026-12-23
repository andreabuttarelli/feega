<script lang="ts">
  type Props = { size: number };

  let { size }: Props = $props();
</script>

<span class="mark" style:--size="{size}px" aria-hidden="true"></span>

<style>
  .mark {
    position: relative;
    flex: none;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    background: var(--phone-feego);
  }

  .mark::before,
  .mark::after {
    content: '';
    position: absolute;
    top: 36%;
    left: 35%;
    width: 12%;
    height: 20%;
    border-radius: 7px;
    background: #fff;
  }

  .mark::after {
    left: 57%;
  }
</style>
