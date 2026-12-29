import { useEffect, useRef, useState } from 'react';
import { BEAT_SEED_RANGE, BEAT_STAGGER_MS, FEEGO_FACES, MORPH_MS, applyMorph, beatSequence, createMorphFrame, easeInOutExpo, planMorph, toMorphSpec, type AvatarMove } from '../../../packages/faces/src';
import { useMoving } from './pixel/use-moving';

export type Nudge = { move: AvatarMove };

export function useLivingFace(start: string) {
  const moving = useMoving();
  const [spec, setSpec] = useState(() => toMorphSpec(FEEGO_FACES[start]));
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const shown = useRef(spec);
  const [clock] = useState(() => ({ next: beatSequence(start, Math.floor(Math.random() * BEAT_SEED_RANGE)), startedAt: Date.now() }));

  useEffect(() => {
    if (!moving) {
      return;
    }

    let timer: ReturnType<typeof setTimeout>;
    let frame = 0;

    const beat = () => {
      const next = clock.next(Date.now() - clock.startedAt);
      const plan = planMorph(shown.current, toMorphSpec(FEEGO_FACES[next.face]));
      const morphing = createMorphFrame(plan);
      let from = 0;

      const tick = (now: number) => {
        from ||= now;
        const t = Math.min(1, (now - from) / MORPH_MS);
        applyMorph(plan, easeInOutExpo(t), morphing);
        setSpec({ ...morphing });
        if (t < 1) {
          frame = requestAnimationFrame(tick);
        }
      };

      shown.current = morphing;
      setNudge(next.move ? { move: next.move } : null);
      frame = requestAnimationFrame(tick);
      timer = setTimeout(beat, next.holdMs);
    };

    timer = setTimeout(beat, Math.random() * BEAT_STAGGER_MS);

    return () => (clearTimeout(timer), cancelAnimationFrame(frame));
  }, [moving, clock]);

  return { spec, nudge };
}
