import { alternativePath } from '../alternatives';
import { Scene } from './dither';
import figma from './logos/figma.svg?raw';
import framer from './logos/framer.svg?raw';
import lovable from './logos/lovable.svg?raw';
import onlook from './logos/onlook.svg?raw';

export interface CompareCard {
  readonly name: string;
  readonly title: string;
  readonly href: string;
  readonly logo: string;
  readonly backdrop: Scene;
}

const COMPETITORS = [
  { name: 'Figma', slug: 'figma', logo: figma, backdrop: Scene.Windows },
  { name: 'Lovable', slug: 'lovable', logo: lovable, backdrop: Scene.Sunset },
  { name: 'Framer', slug: 'framer', logo: framer, backdrop: Scene.Forge },
  { name: 'Onlook', slug: 'onlook', logo: onlook, backdrop: Scene.Tiles }
] as const;

export const COMPARE_CARDS: readonly CompareCard[] = COMPETITORS.map(({ name, slug, logo, backdrop }) => ({
  name,
  logo,
  backdrop,
  title: `Feega vs ${name}`,
  href: alternativePath(slug)
}));
