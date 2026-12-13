<div class="mock" data-slop-example>
  <div class="dots">
    {#each Array.from({ length: 14 }, (_, i) => i) as n (n)}
      <i style="background: hsl({210 + n * 6} {55 + (n % 4) * 5}% {45 + (n % 3) * 4}%)"></i>
    {/each}
  </div>
  <p class="sizes">
    {#each [11, 13, 15, 17, 20, 24, 29] as size (size)}
      <span style="font-size: {size}px">Aa</span>
    {/each}
  </p>
</div>

<style>
  .mock {
    display: grid;
    gap: 18px;
    justify-items: center;
    width: 82%;
  }

  .dots {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 7px;
  }

  i {
    display: block;
    width: 20px;
    height: 20px;
    border-radius: 50%;
  }

  .sizes {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin: 0;
    color: rgb(255 255 255 / 0.75);
  }
</style>
