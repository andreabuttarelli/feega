<script lang="ts">
  type Image = { src: string; width: number; height: number; alt: string; caption: string };

  let { image }: { image: Image } = $props();
</script>

<figure>
  <img src={image.src} alt={image.alt} width={image.width} height={image.height} loading="lazy" />
  <figcaption>{image.caption}</figcaption>
</figure>

<style>
  figure {
    margin: 0;
  }

  img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 12px;
    box-shadow:
      0 0 0 1px rgb(255 255 255 / 0.1),
      0 24px 60px rgb(0 0 0 / 0.6);
  }

  figcaption {
    display: inline-block;
    margin-top: 12px;
    padding: 2px 10px;
    border-radius: 999px;
    background: #17181c;
    color: #2f6bff;
    font-family: 'Fragment Mono', monospace;
    font-size: 14px;
  }
</style>
