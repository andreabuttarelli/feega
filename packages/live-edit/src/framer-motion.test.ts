import { describe, expect, it } from 'vitest';
import { Preset } from './motion-presets';
import { Lock, MotionField, Trigger, framerRead, framerWrite } from './framer-motion';

const at = (text: string) => text.indexOf('<motion');

const HERO = `<motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1, ease: [0.87, 0, 0.13, 1] }} className="hero" />`;

const written = (text: string, field: MotionField, value: string) => {
  const out = framerWrite(text, at(text), field, value);
  return out.ok ? out.text : out.reason;
};

describe('reading framer motion', () => {
  it('reads trigger, duration, delay and easing from literals', () => {
    expect(framerRead(HERO, at(HERO))).toEqual({ trigger: Trigger.Load, duration: 0.6, delay: 0.1, easing: Preset.ExpoInOut, locks: {} });
  });

  it('is not a motion element for a plain tag', () => {
    expect(framerRead('<div animate={{ x: 1 }} />', 0)).toBeNull();
  });

  it('reads the in view and hover triggers', () => {
    expect(framerRead('<motion.li whileInView={{ opacity: 1 }} />', 0)?.trigger).toBe(Trigger.InView);
    expect(framerRead('<m.button whileHover={{ scale: 1.1 }} />', 0)?.trigger).toBe(Trigger.Hover);
  });

  it('has nothing set when there is no transition', () => {
    expect(framerRead('<motion.div animate={{ x: 1 }} />', 0)).toMatchObject({ duration: null, delay: null, easing: null, locks: {} });
  });

  it('locks only the field that is an expression', () => {
    const text = '<motion.div animate={{ x: 1 }} transition={{ duration: base, delay: 0.2 }} />';

    expect(framerRead(text, 0)).toMatchObject({ duration: null, delay: 0.2, locks: { [MotionField.Duration]: Lock.Dynamic } });
  });

  it('locks everything when the transition is a variable', () => {
    const text = '<motion.div animate={{ x: 1 }} transition={spring} />';

    expect(framerRead(text, 0)?.locks).toEqual({ [MotionField.Duration]: Lock.Dynamic, [MotionField.Delay]: Lock.Dynamic, [MotionField.Easing]: Lock.Dynamic });
  });

  it('locks timing of a spring', () => {
    const text = '<motion.div animate={{ x: 1 }} transition={{ type: "spring", stiffness: 200 }} />';

    expect(framerRead(text, 0)?.locks[MotionField.Duration]).toBe(Lock.Spring);
  });

  it('locks the trigger when several are set, or none', () => {
    expect(framerRead('<motion.div animate={{ x: 1 }} whileHover={{ x: 2 }} />', 0)?.locks[MotionField.Trigger]).toBe(Lock.Triggers);
    expect(framerRead('<motion.div />', 0)?.locks[MotionField.Trigger]).toBe(Lock.NoTarget);
  });

  it('calls an easing it has no preset for custom', () => {
    expect(framerRead('<motion.div animate={{ x: 1 }} transition={{ ease: "anticipate" }} />', 0)?.easing).toBe('custom');
  });
});

describe('writing framer motion', () => {
  it('changes a duration in place', () => {
    expect(written(HERO, MotionField.Duration, '0.9')).toBe(HERO.replace('duration: 0.6', 'duration: 0.9'));
  });

  it('adds a missing key to the transition', () => {
    const text = '<motion.div animate={{ x: 1 }} transition={{ duration: 0.4 }} />';

    expect(written(text, MotionField.Delay, '0.2')).toBe('<motion.div animate={{ x: 1 }} transition={{ duration: 0.4, delay: 0.2 }} />');
  });

  it('adds the transition when there is none', () => {
    expect(written('<motion.div animate={{ x: 1 }} />', MotionField.Duration, '0.5')).toBe('<motion.div animate={{ x: 1 }} transition={{ duration: 0.5 }} />');
  });

  it('writes an easing preset as framer syntax', () => {
    expect(written(HERO, MotionField.Easing, Preset.EaseOut)).toBe(HERO.replace('[0.87, 0, 0.13, 1]', '"easeOut"'));
    expect(written('<motion.div animate={{ x: 1 }} />', MotionField.Easing, Preset.ExpoInOut)).toContain('transition={{ ease: [0.87, 0, 0.13, 1] }}');
  });

  it('refuses a dynamic transition and a dynamic key', () => {
    expect(written('<motion.div animate={{ x: 1 }} transition={spring} />', MotionField.Duration, '1')).toContain('expression');
    expect(written('<motion.div animate={{ x: 1 }} transition={{ duration: base }} />', MotionField.Duration, '1')).toContain('expression');
  });

  it('moves the animate target to another trigger', () => {
    expect(written(HERO, MotionField.Trigger, Trigger.InView)).toBe(HERO.replace('animate=', 'whileInView='));
  });

  it('drops initial when the trigger becomes hover', () => {
    const text = '<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} />';

    expect(written(text, MotionField.Trigger, Trigger.Hover)).toBe('<motion.div whileHover={{ opacity: 1 }} />');
  });

  it('refuses to move the trigger when several are set', () => {
    expect(written('<motion.div animate={{ x: 1 }} whileHover={{ x: 2 }} />', MotionField.Trigger, Trigger.InView)).toContain('several');
  });
});
