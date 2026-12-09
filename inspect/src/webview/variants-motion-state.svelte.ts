import type { ToView, ViewMessage } from '../messages';

type Heard<K extends ToView> = Extract<ViewMessage, { kind: K }>;

export const heard = $state<{ variants: Heard<ToView.Variants> | null; motion: Heard<ToView.MotionProps> | null }>({ variants: null, motion: null });

export const variantsHeard = (m: Heard<ToView.Variants>) => (heard.variants = m);

export const motionHeard = (m: Heard<ToView.MotionProps>) => (heard.motion = m);
