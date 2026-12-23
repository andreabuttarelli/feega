export const MIN_CORES = 5;
export const PROBE_FRAMES = 20;
export const SLOW_FRAME_MS = 34;

type Power = { saveData?: boolean };

const framesTook = (count: number) =>
  new Promise<number>((resolve) => {
    const start = performance.now();
    let left = count;
    const tick = () => (--left > 0 ? requestAnimationFrame(tick) : resolve((performance.now() - start) / count));
    requestAnimationFrame(tick);
  });

export const enoughCores = (cores: number | undefined): boolean => (cores ?? 0) >= MIN_CORES;

export const saving = (connection: Power | undefined): boolean => connection?.saveData === true;

export async function machineAllows(): Promise<boolean> {
  const connection = (navigator as unknown as { connection?: Power }).connection;
  if (!enoughCores(navigator.hardwareConcurrency) || saving(connection)) {
    return false;
  }

  return (await framesTook(PROBE_FRAMES)) <= SLOW_FRAME_MS;
}
