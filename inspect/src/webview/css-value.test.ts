import { describe, expect, it } from 'vitest';
import { oneValue, paintValue } from './css-value';

describe('values read from the page stay one value in the editor', () => {
  it.each(['red', '#ff5100', 'rgb(1 2 3 / 50%)', 'var(--brand, #fff)', 'color-mix(in srgb, red 50%, blue)', 'linear-gradient(180deg, red 0%, blue 100%)', 'url("https://a.test/x;y.png")'])('keeps %s', (text) => {
    expect(oneValue(text)).toBe(text);
  });

  it.each(['red;position:fixed;inset:0', "'x';position:fixed", 'red}body{display:none', "red 'open", 'red "a\n;position:fixed', 'rgb(1', 'red)', 'red /* ;', 'red\\'])('drops %j', (text) => {
    expect(oneValue(text)).toBe('');
  });

  it.each(['url(https://a.test/beacon)', 'color(srgb 0 0 0) url(/logout)', 'image-set("https://a.test/x" 1x)', 'u\\72l(https://a.test/x)'])('never fetches anything for a colour: %s', (text) => {
    expect(paintValue(text)).toBe('');
  });
});
