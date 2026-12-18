<div class="mock" data-slop-example>
  {#each [0, 1, 2] as n (n)}
    <div class="col">
      <i class="icon"></i>
      <i class="line"></i>
      <i class="line short"></i>
    </div>
  {/each}
</div>

<style>
  .mock {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    width: 82%;
  }

  .col {
    display: grid;
    justify-items: center;
    gap: 8px;
    padding: 16px 8px;
    border-radius: 8px;
    background: #2a2d36;
  }

  .icon {
    width: 26px;
    height: 26px;
    border-radius: 8px;
    background: #4a7cff;
  }

  .line {
    display: block;
    width: 70%;
    height: 6px;
    border-radius: 3px;
    background: rgb(255 255 255 / 0.4);
  }

  .short {
    width: 45%;
    background: rgb(255 255 255 / 0.2);
  }
</style>
