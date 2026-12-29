import { useEffect, useRef, useState } from 'react';
import { BEAT_SEED_RANGE, BEAT_STAGGER_MS, FEEGO_FACES, MORPH_MS, applyMorph, beatSequence, createMorphFrame, easeInOutExpo, planMorph, toMorphSpec, type AvatarMove } from '../../../packages/faces/src';
import { useOnScreen } from './on-screen';
import { useMoving } from './pixel/use-moving';

const VISIBLE_STEP = 0.02;

export type Nudge = { move: AvatarMove };
export type Mood = { face: string; move: AvatarMove | null };

export function useLivingFace(start: string, everyMs: number, onNudge: (nudge: Nudge | null) => void, mood?: Mood) {
  const awake = useMoving();
  const onScreen = useOnScreen();
  const moving = awake && onScreen;
  const [spec, setSpec] = useState(() => toMorphSpec(FEEGO_FACES[mood?.face ?? start]));
  const shown = useRef(spec);
  const [clock] = useState(() => ({ next: beatSequence(start, Math.floor(Math.random() * BEAT_SEED_RANGE)), startedAt: Date.now() }));

  useEffect(() => {
    if (!moving) {
      return;
    }

    let timer: ReturnType<typeof setTimeout>;
    let frame = 0;

    const beat = () => {
      const next = mood ? { ...mood, holdMs: null } : clock.next(Date.now() - clock.startedAt);
      const plan = planMorph(shown.current, toMorphSpec(FEEGO_FACES[next.face]));
      const morphing = createMorphFrame(plan);
      let from = 0;
      let drawn = 0;
      let drawnAt = 0;

      const tick = (now: number) => {
        from ||= now;
        const t = Math.min(1, (now - from) / MORPH_MS);
        const eased = easeInOutExpo(t);

        if (t === 1 || (eased - drawn >= VISIBLE_STEP && now - drawnAt >= everyMs)) {
          drawn = eased;
          drawnAt = now;
          applyMorph(plan, eased, morphing);
          setSpec({ ...morphing });
        }
        if (t < 1) {
          frame = requestAnimationFrame(tick);
        }
      };

      shown.current = morphing;
      onNudge(next.move ? { move: next.move } : null);
      frame = requestAnimationFrame(tick);
      if (next.holdMs !== null) {
        timer = setTimeout(beat, next.holdMs);
      }
    };

    timer = setTimeout(beat, mood ? 0 : Math.random() * BEAT_STAGGER_MS);

    return () => (clearTimeout(timer), cancelAnimationFrame(frame));
  }, [moving, clock, everyMs, onNudge, mood]);

  return moving || !mood ? spec : toMorphSpec(FEEGO_FACES[mood.face]);
}
