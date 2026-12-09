'use client';

import { motion } from 'motion/react';

export function Hero() {
  return (
    <motion.h1 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1, ease: 'easeOut' }} className="text-5xl font-medium tracking-tight">
      Design in your codebase
    </motion.h1>
  );
}
