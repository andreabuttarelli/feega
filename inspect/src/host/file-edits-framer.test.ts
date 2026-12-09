import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MotionField, Trigger } from '@feega/live-edit/framer-motion';
import { fileEdits } from './file-edits';

const HERO = `import { motion } from 'motion/react';

export function Hero() {
  return <motion.h1 initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>Hi</motion.h1>;
}
`;

function app(): string {
  const root = mkdtempSync(join(tmpdir(), 'framer-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), '{}');
  writeFileSync(join(root, 'src/hero.tsx'), HERO);
  return root;
}

describe('framer motion through the editor', () => {
  it('reads the element at a position', async () => {
    expect(await fileEdits(app()).framer('src/hero.tsx:4:10')).toMatchObject({ trigger: Trigger.Load, duration: 0.4 });
  });

  it('writes into the source, lands in history and undoes', async () => {
    const root = app();
    const edits = fileEdits(root);

    const out = await edits.setMotion('src/hero.tsx:4:10', MotionField.Duration, '0.8');

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'src/hero.tsx'), 'utf8')).toBe(HERO.replace('0.4', '0.8'));
    expect(edits.history()[0]).toMatchObject({ prop: 'duration', files: ['src/hero.tsx'] });
    await edits.undo();
    expect(readFileSync(join(root, 'src/hero.tsx'), 'utf8')).toBe(HERO);
  });

  it('refuses outside the workspace', async () => {
    expect((await fileEdits(app()).setMotion('../x.tsx:1:1', MotionField.Delay, '1')).ok).toBe(false);
  });
});
