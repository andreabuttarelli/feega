<div class="mock" data-slop-example>
  <div class="outer">
    <div class="inner">
      <div class="innermost"><i class="line"></i><i class="line short"></i></div>
    </div>
  </div>
</div>

<style>
  .mock {
    width: 72%;
  }

  .outer {
    padding: 14px;
    border-radius: 16px;
    background: #2a2d36;
    box-shadow: 0 10px 26px rgb(0 0 0 / 0.6);
  }

  .inner {
    padding: 14px;
    border-radius: 12px;
    background: #3a3f4c;
    box-shadow: 0 6px 16px rgb(0 0 0 / 0.5);
  }

  .innermost {
    display: grid;
    gap: 8px;
    padding: 14px;
    border-radius: 8px;
    background: rgb(255 255 255 / 0.18);
    box-shadow: 0 3px 8px rgb(0 0 0 / 0.4);
  }

  .line {
    display: block;
    height: 6px;
    border-radius: 3px;
    background: rgb(255 255 255 / 0.5);
  }

  .short {
    width: 55%;
    background: rgb(255 255 255 / 0.25);
  }
</style>
