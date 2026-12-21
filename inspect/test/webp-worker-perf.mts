import { chromium } from 'playwright';

const SHOT = { width: 1440, height: 3000 };
const SHOTS = 8;
const RUNS = Number(process.env.RUNS ?? 3);

const PAGE = `(async () => {
  const noise = () => {
    const c = document.createElement('canvas');
    c.width = ${SHOT.width};
    c.height = ${SHOT.height};
    const g = c.getContext('2d');
    for (let i = 0; i < 400; i++) {
      g.fillStyle = 'hsl(' + ((i * 37) % 360) + ',60%,' + (20 + (i % 50)) + '%)';
      g.fillRect((i * 97) % ${SHOT.width}, (i * 53) % ${SHOT.height}, 200, 160);
    }
    return c.toDataURL('image/png');
  };
  const pngs = Array.from({ length: ${SHOTS} }, noise);

  const mainThread = (png) => new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext('2d').drawImage(image, 0, 0);
      resolve(canvas.toDataURL('image/webp', 0.82));
    };
    image.src = png;
  });

  const workerSource = 'onmessage = async ({ data }) => { const c = new OffscreenCanvas(data.bitmap.width, data.bitmap.height); c.getContext("2d").drawImage(data.bitmap, 0, 0); const b = await c.convertToBlob({ type: "image/webp", quality: 0.82 }); postMessage({ id: data.id, url: new FileReaderSync().readAsDataURL(b) }); }';
  const worker = new Worker(URL.createObjectURL(new Blob([workerSource])));
  const pending = new Map();
  worker.onmessage = ({ data }) => pending.get(data.id)(data.url);
  let id = 0;
  const inWorker = async (png) => {
    const bitmap = await createImageBitmap(await (await fetch(png)).blob());
    const mine = ++id;
    const answer = new Promise((resolve) => pending.set(mine, resolve));
    worker.postMessage({ id: mine, bitmap }, [bitmap]);
    return answer;
  };

  const measure = async (encode) => {
    const long = [];
    const gaps = [];
    let last = performance.now();
    let on = true;
    const tick = (t) => { gaps.push(t - last); last = t; on && requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    new PerformanceObserver((l) => l.getEntries().forEach((e) => long.push(e.duration))).observe({ entryTypes: ['longtask'] });
    const t0 = performance.now();
    await Promise.all(pngs.map(encode));
    const total = performance.now() - t0;
    await new Promise((r) => setTimeout(r, 200));
    on = false;
    gaps.sort((a, b) => a - b);
    return { totalMs: Math.round(total), longTasks: long.length, longMs: Math.round(long.reduce((a, b) => a + b, 0)), worstFrameMs: Math.round(gaps[gaps.length - 1] || 0) };
  };

  await inWorker(pngs[0]);
  const out = [];
  for (let i = 0; i < ${RUNS}; i++) {
    out.push({ run: i + 1, mainThread: await measure(mainThread), worker: await measure(inWorker) });
  }
  return out;
})()`;

const browser = await chromium.launch({ headless: false, args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await page.goto('about:blank');
console.log(JSON.stringify(await page.evaluate(PAGE), null, 1));
await browser.close();
