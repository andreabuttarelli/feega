import type { ReactNode } from 'react';
import type { Brief, CardKind } from '../../../../packages/swipe-model/src';
import type { Look } from '../../state/project-face';

export type Size = { width: number; height: number };

export type HeroSize = Size & { clear: number };

export type CardData = {
  id: string;
  kind: CardKind;
  agent: string;
  look: Look;
  project: string;
  title: string;
  brief: Brief;
  yesLabel: string;
  yesWord: string;
  hero: (size: HeroSize) => ReactNode;
  details: string;
};

export type Tally = { applied: number; sent: number; declined: number; later: number };
