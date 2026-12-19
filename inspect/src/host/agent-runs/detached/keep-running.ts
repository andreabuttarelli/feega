export enum KeepRunning {
  WhileOpen = 'whileOpen',
  Always = 'always'
}

export const DEFAULT_KEEP_RUNNING = KeepRunning.Always;

export const KEEP_RUNNING: Record<KeepRunning, { label: string }> = {
  [KeepRunning.WhileOpen]: { label: 'Only while the editor is open' },
  [KeepRunning.Always]: { label: 'Even after the editor closes' }
};

export const keepRunningOf = (value: unknown): KeepRunning => (Object.values(KeepRunning).includes(value as KeepRunning) ? (value as KeepRunning) : DEFAULT_KEEP_RUNNING);
