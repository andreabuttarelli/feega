const RETIRED_PAGES = [
  'ai-video-generator',
  'ai-video-styles',
  'claymation-ai',
  '3d-animation-maker',
  'ai-commercial-maker',
  'paper-cutout-animation',
  '80s-retro-video',
  'anime-video-generator',
  'spotify-canvas-maker',
  'ai-video-upscaler',
  'ai-node-editor'
];

const RETIRED_SECTIONS = ['work'];

export const isGone = (path: string) => RETIRED_PAGES.includes(path) || RETIRED_SECTIONS.some((section) => path.startsWith(`${section}/`));
