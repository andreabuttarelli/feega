<div class="lights" aria-hidden="true"><i class="close"></i><i class="shrink"></i><i class="grow"></i></div>

<style>
  .lights {
    display: flex;
    flex: none;
    gap: calc(var(--light, 9px) * 0.67);
    align-items: center;
    height: calc(var(--light, 9px) * 2);
    padding-inline: calc(var(--light, 9px) * 0.75);
    padding-top: calc(var(--light, 9px) * 0.25);
    background: var(--sh-bg, #080808);
  }

  i {
    width: var(--light, 9px);
    height: var(--light, 9px);
    border-radius: 50%;
  }

  .close {
    background: #ff5f57;
  }

  .shrink {
    background: #febc2e;
  }

  .grow {
    background: #28c840;
  }
</style>
