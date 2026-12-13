<div class="mock" data-slop-example>
  <i class="pill"></i>
  <i class="title"></i>
  <i class="title short"></i>
  <i class="sub"></i>
  <div class="row"><i class="btn solid"></i><i class="btn"></i></div>
</div>

<style>
  .mock {
    display: grid;
    justify-items: center;
    gap: 9px;
    width: 70%;
  }

  i {
    display: block;
    border-radius: 4px;
    background: rgb(255 255 255 / 0.8);
  }

  .pill {
    width: 36%;
    height: 14px;
    border-radius: 999px;
    background: #24407a;
  }

  .title {
    width: 80%;
    height: 14px;
  }

  .short {
    width: 55%;
  }

  .sub {
    width: 60%;
    height: 6px;
    margin-top: 4px;
    background: rgb(255 255 255 / 0.3);
  }

  .row {
    display: flex;
    gap: 8px;
    margin-top: 6px;
  }

  .btn {
    width: 54px;
    height: 16px;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.25);
  }

  .solid {
    background: #c24a14;
  }
</style>
