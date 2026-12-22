import { VERTEX, fragmentOf } from './post-shaders.js';

export const SHADER_ATTR = 'data-feega-shader';

const CANVAS = `canvas[${SHADER_ATTR}]`;
const WATCHED = [SHADER_ATTR, 'data-colour-1', 'data-colour-2', 'data-colour-3', 'data-colour-4', 'data-speed', 'data-scale'];
const COLOURS = ['c1', 'c2', 'c3', 'c4'];
const LOOP_MS = 14_000;
const FRAME_MS = 1000 / 30;
const SLOWEST_STEP_MS = 60;
const STILL_AT = 0.2;
const CALM = 0.55;
const SCREEN_SCALE = 0.7;
const MAX_SIDE = 2700;
const PORTRAIT = 0.8;
const WIDE = 1.05;
const FADE = { duration: 700, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' };
const LESS_MOTION = '(prefers-reduced-motion: reduce)';
const NO_ZONE = [-9999, -9999, -9998, -9998];
const ZONES = 2;

const painters = new WeakMap();
const greeted = new WeakSet();

const numberOf = (canvas, name) => {
  const value = Number(canvas.getAttribute(name) ?? 1);

  return Number.isFinite(value) && value >= 0 ? value : 1;
};

function colourReader(doc) {
  const pad = doc.createElement('canvas');
  pad.width = 1;
  pad.height = 1;
  const context = pad.getContext('2d', { willReadFrequently: true });

  return (text) => {
    context.fillStyle = '#000000';
    context.fillStyle = text;
    context.fillRect(0, 0, 1, 1);

    return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((one) => one / 255);
  };
}

function programOf(gl, id) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragmentOf(id)]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const places = new Map();

  return (name) => (places.has(name) || places.set(name, gl.getUniformLocation(program, name)), places.get(name));
}

function zonesOf(canvas, scale) {
  const frame = canvas.getBoundingClientRect();
  const texts = [...canvas.parentElement.children].filter((one) => one !== canvas && one.textContent.trim() !== '').slice(-ZONES);
  const boxes = texts.map((one) => {
    const box = one.getBoundingClientRect();

    return [box.left - frame.left, frame.bottom - box.bottom, box.right - frame.left, frame.bottom - box.top].map((side) => side * scale);
  });

  return { ink: texts.at(-1), values: [...boxes, NO_ZONE, NO_ZONE].slice(0, ZONES).flat() };
}

function painterOf(win, canvas) {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, powerPreference: 'low-power' });
  const colour = colourReader(win.document);
  const calmMotion = win.matchMedia(LESS_MOTION);
  let place = null;
  let shown = false;
  let looping = 0;
  let last = 0;
  let clock = STILL_AT * LOOP_MS;
  let sharp = 0;

  function measure() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!place || width === 0 || height === 0) {
      return false;
    }
    const scale = Math.min(sharp || SCREEN_SCALE, MAX_SIDE / Math.max(width, height));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const m = Math.min(canvas.width, canvas.height * PORTRAIT);
    const wide = canvas.width / m;
    const { ink, values } = zonesOf(canvas, scale);
    gl.uniform2f(place('r'), canvas.width, canvas.height);
    gl.uniform1f(place('m'), m);
    gl.uniform1f(place('k'), numberOf(canvas, 'data-scale'));
    gl.uniform1f(place('calm'), CALM);
    gl.uniform2f(place('o'), wide > WIDE ? wide * 0.5 - 0.42 : 0, wide > WIDE ? 0.04 : 0.12);
    COLOURS.forEach((name, at) => gl.uniform3f(place(name), ...colour(canvas.getAttribute(`data-colour-${at + 1}`) ?? '#000000')));
    gl.uniform3f(place('ink'), ...colour(ink ? win.getComputedStyle(ink).color : '#ffffff'));
    gl.uniform4fv(place('zone[0]'), values);

    return true;
  }

  function paint() {
    gl.uniform1f(place('p'), (clock / LOOP_MS) % 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function step(now) {
    looping = win.requestAnimationFrame(step);
    const passed = now - last;
    if (passed < FRAME_MS - 1) {
      return;
    }
    last = now;
    clock += Math.min(passed, SLOWEST_STEP_MS) * numberOf(canvas, 'data-speed');
    paint();
  }

  function run() {
    win.cancelAnimationFrame(looping);
    looping = shown && place && !calmMotion.matches ? win.requestAnimationFrame(step) : 0;
  }

  function refresh() {
    measure() && paint();
  }

  function setUp() {
    place = gl && fragmentOf(canvas.getAttribute(SHADER_ATTR)) ? programOf(gl, canvas.getAttribute(SHADER_ATTR)) : null;
    canvas.hidden = place === null;
    refresh();
    run();
  }

  const sizes = new win.ResizeObserver(refresh);
  const seen = new win.IntersectionObserver(([entry]) => ((shown = entry.isIntersecting), run()));
  sizes.observe(canvas);
  [...canvas.parentElement.children].forEach((one) => one !== canvas && sizes.observe(one));
  seen.observe(canvas);
  calmMotion.addEventListener('change', run);
  canvas.addEventListener('webglcontextlost', (event) => (event.preventDefault(), win.cancelAnimationFrame(looping)));
  canvas.addEventListener('webglcontextrestored', setUp);
  win.document.fonts?.ready.then(refresh);
  setUp();
  if (place && !greeted.has(win) && !calmMotion.matches) {
    canvas.animate([{ opacity: 0 }, { opacity: 1 }], FADE);
  }
  greeted.add(win);

  return {
    setUp,
    refresh,
    sharpen(scale) {
      sharp = scale;
      canvas.getAnimations().forEach((one) => one.finish());
      refresh();
    },
    stop() {
      win.cancelAnimationFrame(looping);
      sizes.disconnect();
      seen.disconnect();
      calmMotion.removeEventListener('change', run);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}

export function watchPosts(win, root) {
  const live = new Map();

  function sync() {
    const now = new Set(root.querySelectorAll(CANVAS));
    [...live].filter(([canvas]) => !now.has(canvas)).forEach(([canvas, painter]) => (painter.stop(), live.delete(canvas)));
    now.forEach((canvas) => {
      if (!live.has(canvas)) {
        live.set(canvas, painterOf(win, canvas));
        painters.set(canvas, live.get(canvas));
      }
    });
  }

  new win.MutationObserver((changes) => {
    sync();
    changes.forEach(({ type, target, attributeName }) => type === 'attributes' && painters.get(target)?.[attributeName === SHADER_ATTR ? 'setUp' : 'refresh']());
  }).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: WATCHED });
  sync();
}

export async function withSharpPosts(doc, scale, draw) {
  const posts = [...doc.querySelectorAll(CANVAS)].flatMap((canvas) => painters.get(canvas) ?? []);
  posts.forEach((one) => one.sharpen(scale));
  try {
    return await draw();
  } finally {
    posts.forEach((one) => one.sharpen(0));
  }
}
