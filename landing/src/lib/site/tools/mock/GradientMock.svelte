<div class="mock" data-slop-example>
  <div class="hero" style="background: linear-gradient(135deg, #6366f1, #8b5cf6)">
    <i class="bar wide"></i>
    <i class="bar"></i>
    <i class="btn"></i>
  </div>
</div>

<style>
  .mock {
    width: 78%;
  }

  .hero {
    display: grid;
    justify-items: center;
    gap: 10px;
    padding: 34px 16px;
    border-radius: 10px;
  }

  .bar,
  .btn {
    display: block;
    height: 8px;
    border-radius: 4px;
    background: rgb(255 255 255 / 0.85);
  }

  .wide {
    width: 70%;
    height: 12px;
  }

  .bar {
    width: 45%;
  }

  .btn {
    width: 24%;
    height: 14px;
    margin-top: 6px;
    border-radius: 999px;
  }
</style>
