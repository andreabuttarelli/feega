const HEAD = `precision highp float;
uniform vec2 r;
uniform float p;
uniform float k;
uniform float m;
uniform vec2 o;
uniform vec3 c1;
uniform vec3 c2;
uniform vec3 c3;
uniform vec3 c4;
uniform vec3 ink;
uniform vec4 zone[2];
uniform float calm;
const float T = 6.2831853;

float h(vec2 v) { v = fract(v * vec2(123.34, 456.21)); v += dot(v, v + 45.32); return fract(v.x * v.y); }
float n(vec2 v) { vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 v) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n(v); v = mat2(1.6, 1.2, -1.2, 1.6) * v; a *= .5; } return s; }
float bay(vec2 q) { q = mod(q, 4.); vec2 a = mod(q, 2.), b = floor(q / 2.); return (4. * mod(a.x * 2. + a.y * 3., 4.) + mod(b.x * 2. + b.y * 3., 4.) + .5) / 16.; }
vec2 loop(float s) { return s * vec2(cos(T * p), sin(T * p)); }
mat2 spin(float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)); }
vec2 at(vec2 f) { return (f - .5 * r) / m; }

vec3 linear(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 display(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float light(vec3 c) { return dot(linear(c), vec3(.2126, .7152, .0722)); }

float covered(vec2 f, vec4 box) {
  vec2 d = max(box.xy - f, f - box.zw);
  return 1. - smoothstep(0., FEATHER * m, max(d.x, d.y));
}

vec3 legible(vec3 col, vec2 f) {
  float near = max(covered(f, zone[0]), covered(f, zone[1]));
  float inkLight = light(ink), ground = light(c1), here = light(col);
  float lighter = step(ground, inkLight);
  float most = (inkLight + .05) / 5. - .05;
  float least = (inkLight + .05) * 5. - .05;
  float past = mix(clamp((least - here) / max(ground - here, .0001), 0., 1.), clamp((here - most) / max(here - ground, .0001), 0., 1.), lighter);
  return display(mix(linear(col), linear(c1), max(past, calm * QUIET) * near));
}
`;

const FOOT = `
void main() {
  vec2 f = gl_FragCoord.xy;
  gl_FragColor = vec4(legible(clamp(paint(f), 0., 1.), f), 1.);
}
`;

const orb = `
vec3 paint(vec2 f) {
  vec2 u = at(f), c = u - o;
  float R = .34 * k, d = length(c);
  vec3 col = c1;
  for (int i = 0; i < 3; i++) {
    float s = 38. + float(i) * 26.;
    vec2 g = u * s + float(i) * 17.3, id = floor(g);
    float q = h(id);
    vec2 j = vec2(h(id + 3.1), h(id + 7.7)) - .5;
    float tw = .55 + .45 * sin(T * (p * (1. + floor(q * 3.)) + q * 9.));
    col += step(.9, q) * tw * smoothstep(.13, .0, length(fract(g) - .5 - j * .6)) * mix(c2, c4, .7) * .9;
  }
  vec2 dir = normalize(c + .0001);
  float out1 = max(d - R, 0.), g = exp(-out1 * 9.);
  float warm = smoothstep(.35, 1., dot(dir, normalize(vec2(.8, -.6))));
  col += mix(g * c2 * .62 + exp(-out1 * 30.) * mix(c2, c4, .45) * .6, c3 * (g * g * .5 + exp(-out1 * 34.) * .8), warm);
  if (d < R) {
    float z = sqrt(R * R - d * d);
    vec3 N = vec3(c, z) / R;
    vec2 q = N.xy * 1.5 + loop(.42);
    float a = fbm(q * 1.7 + fbm(q * 2.3 - loop(.3)) * 2.2);
    float b = fbm(N.yx * 2.6 + a * 1.8 - loop(.35));
    vec3 s = mix(mix(c1, c2, .3), c2, smoothstep(.22, .58, a));
    s = mix(s, mix(c2, c4, .72), smoothstep(.5, .8, b) * .88);
    vec3 L = normalize(vec3(-.55, .65, .6));
    s *= .26 + .92 * max(dot(N, L), 0.);
    s += pow(max(dot(reflect(-L, N), vec3(0, 0, 1)), 0.), 26.) * .7 * c4;
    s += pow(1. - N.z, 3.) * mix(c2, c4, .4) * 1.15;
    s += pow(max(dot(N, normalize(vec3(.8, -.6, .15))), 0.), 3.) * c3 * .95;
    col = mix(col, s, smoothstep(R, R - .006, d));
  }
  return pow(clamp(col, 0., 1.), vec3(.94));
}
`;

const sun = `
vec3 paint(vec2 f) {
  float s = m / 104.;
  vec2 cell = floor(f / s), u = at((cell + .5) * s), c = u - o;
  float b = bay(cell), d = length(c), y = c.y, R = .3 * k;
  float cloud = fbm(vec2(u.x * 2.4, y * 7.) + loop(.5));
  vec3 night = mix(c1, c2, .06), mid = mix(c1, c2, .78);
  vec3 col = mix(mid, night, step(b, clamp((y + .24) * 1.25, 0., 1.) * .95));
  col = mix(col, night, step(b, cloud * 1.3 - .42));
  float bands = step(0., sin(y * 62. - T * p * 2.) + .35 + y * 7.);
  float disc = step(d, R) * max(step(-.02, y), bands);
  col = mix(col, mix(c3, c4, step(b, smoothstep(-.1, .32, y) * .8)), disc);
  col = mix(col, c3, step(b, exp(-(d - R) * 11.) * .5) * step(R, d) * step(-.3, y));
  if (y < -.32) {
    float q = -.32 - y, w = sin(q * 150. + T * p * 3. + sin(u.x * 9. + T * p) * 1.2);
    float lane = step(abs(c.x + w * .03), .27 - q * .18 + .05 * w);
    col = mix(night, mid, step(b, .28 + .25 * w - q * .6));
    col = mix(col, c3, lane * step(b, .8 + .3 * w - q * 3.4));
  }
  float st = h(cell + 4.2);
  return mix(col, c4, step(.993, st) * step(.14, y) * step(R, d) * step(.4, .5 + .5 * sin(T * (p * 2. + st * 40.))));
}
`;

const wave = `
vec3 paint(vec2 f) {
  vec2 u = at(f);
  float broad = max(1., r.x / m * .62), many = broad > 1. ? 23. : 39.;
  float x = (u.x - o.x * .5) / k, half_ = .5 * r.y / m, reach = half_ * 1.55;
  vec3 col = c1;
  float env = exp(-x * x * 8.6 / (broad * broad));
  for (int i = 0; i < 40; i++) {
    if (float(i) > many) break;
    float q = float(i) / many, base = -half_ + q * reach;
    if (u.y < base - .02 || u.y > base + .36 * env + .02) continue;
    float amp = (.05 + .17 * fbm(vec2(x * 4. + q * 3., q * 5.) + loop(.6))) * env;
    float ly = base + amp * (1. + .5 * sin(T * p + q * 6.));
    float d = abs(u.y - ly), w = max(.0017 + .0014 * env, 1.1 / m) * (broad > 1. ? 2.3 : 1.);
    float turn = q + .1 * sin(T * p + x * 3. / broad);
    vec3 tone = mix(mix(c3, c4, smoothstep(.2, .5, turn)), c2, smoothstep(.48, .74, turn));
    float line = smoothstep(w, 0., d) * (.3 + env * 1.1) + exp(-d * 120.) * .1 * env;
    col = mix(col, tone, clamp(line, 0., 1.));
  }
  return col;
}
`;

const bloom = `
float petals(vec2 u) {
  float a = atan(u.x, u.y);
  return length(u) - k * (.13 + .19 * pow(abs(cos(a * 2.5)), .62));
}
vec3 paint(vec2 f) {
  float s = m / 46.;
  vec2 cell = floor(f / s), g = fract(f / s) - .5, u = at((cell + .5) * s);
  vec2 c = spin(.3 * sin(T * p)) * (u - o);
  float d = petals(c), w = .5 + .5 * sin(length(c) * 30. - T * p * 3.);
  float heart = smoothstep(.055 * k, .03 * k, length(c));
  float back = fbm(u * 5. + loop(.7));
  float size = mix(.1 + .26 * smoothstep(.45, .75, back), .5 + .44 * w, smoothstep(.02, -.02, d));
  size = max(size, .72 * exp(-abs(d) * 22.) * step(0., d));
  size = mix(size, .94, heart);
  float dots = smoothstep(size * .5 + .05, size * .5 - .05, length(g));
  vec3 tone = mix(mix(c1, c2, .75), c4, smoothstep(.02, -.02, d));
  return mix(c1, mix(tone, c3, heart), dots);
}
`;

const ribbon = `
vec3 paint(vec2 f) {
  vec2 u = at(f), c = spin(.62) * (u - o);
  vec3 col = c1;
  float px = 1.2 / m;
  for (int i = 0; i < 3; i++) {
    float e = float(i), side = e - 1.;
    float bend = .13 * sin(c.x * 4.2 / k + T * p + e * 1.7) + .06 * sin(c.x * 9. / k - T * p + e * 2.3);
    float turn = c.x * 3.6 / k + T * p * (mod(e, 2.) * 2. - 1.) + e * 2.1;
    float wide = (.045 + .155 * abs(cos(turn))) * k;
    float y = (c.y - bend - side * .19 * k) / wide;
    if (abs(y) > 1.) continue;
    float fold = cos(turn), shade = .5 + .5 * y * sign(fold);
    vec3 a = e < .5 ? c2 : (e < 1.5 ? c3 : mix(c2, c4, .45));
    vec3 body = mix(a, mix(a, c4, .82), smoothstep(.12, 1., shade));
    body = mix(body, mix(a, vec3(0.), .28), smoothstep(.5, .0, abs(fold)) * .55);
    float lines = abs(fract((y * .5 + .5) * 15.) - .5) * 2.;
    float fine = 15. / (wide * m);
    body = mix(body, c4, smoothstep(.72 - fine, .72 + fine, lines) * .5);
    float edge = smoothstep(1., 1. - px / wide * 1.5, abs(y));
    col = mix(col, body, edge);
  }
  return col;
}
`;

const mosaic = `
vec3 paint(vec2 f) {
  float s = k * (o.x > .01 ? r.y / 4. : m / 6.);
  vec2 g = f / s, cell = floor(g), v = fract(g) - .5;
  float q = h(cell + 1.7), time = p * 4. + q * 4.;
  float beat = floor(time), e = fract(time);
  e = e < .62 ? 0. : (e - .62) / .38;
  e = e < .5 ? 16. * e * e * e * e * e : 1. - pow(-2. * e + 2., 5.) / 2.;
  v = spin((mod(beat, 4.) + e + floor(q * 4.)) * T / 4.) * v;
  float px = 1.2 / s, kind = floor(h(cell + 9.3) * 5.), tone = h(cell + 5.1);
  float shape;
  if (kind < 1.) shape = 1. - length(v + .5);
  else if (kind < 2.) shape = min(1. - length(v + .5), 1. - length(v - .5));
  else if (kind < 3.) shape = .5 - length(v);
  else if (kind < 4.) shape = max(.5 - length(v + vec2(.5, 0.)), .5 - length(v - vec2(.5, 0.)));
  else shape = min(.5 - length(v), v.x);
  vec3 a = tone < .42 ? c2 : (tone < .7 ? c3 : c4);
  vec3 b = tone < .42 ? mix(c1, c2, .14) : (tone < .7 ? mix(c1, c3, .16) : mix(c1, c2, .3));
  vec3 col = mix(b, a, smoothstep(-px, px, shape));
  vec2 up = at((cell + .5) * s);
  float low = step(up.y, o.y - .3 - .16 * (h(cell + 2.2) - .5));
  vec2 mid = (cell + .5) * s;
  float under = 0.;
  for (int i = 0; i < 2; i++) { vec2 d = max(zone[i].xy - mid, mid - zone[i].zw); under = max(under, step(max(d.x, d.y), s * .62)); }
  return mix(col, c1, max(low * step(o.x, .01), under));
}
`;

export const VERTEX = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }';

const PAINTS = { orb, sun, wave, bloom, ribbon, mosaic };

export const SHADERS = Object.keys(PAINTS);

const SOFT = '#define FEATHER .16\n#define QUIET 1.\n';
const CLEARS_TILES = '#define FEATHER .004\n#define QUIET 0.\n';

export const fragmentOf = (id) => (PAINTS[id] ? `${id === 'mosaic' ? CLEARS_TILES : SOFT}${HEAD}${PAINTS[id]}${FOOT}` : null);
