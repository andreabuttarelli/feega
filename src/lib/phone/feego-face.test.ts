import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import PixelFace from './PixelFace.svelte';
import PixelWave from '$lib/cloud/ui/PixelWave.svelte';
import { WaveMood } from '../../../packages/pixel-wave/src/wave';

describe('Feego on the web', () => {
  it.each([
    ['the pair page', () => render(PixelFace, { props: { mood: WaveMood.Waiting } })],
    ['the cloud screens', () => render(PixelWave, { props: {} })]
  ])('has the grain body on %s', (_, shown) => {
    const { body } = shown();

    expect(body).toContain('data-testid="feego-face"');
    expect(body).toContain('clipPath');
  });
});
