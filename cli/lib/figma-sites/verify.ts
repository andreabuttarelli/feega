import { VIEWPORT, Screen, type Audit, type Judge } from './ports';
import { ssimOf } from './ssim';

export const SSIM_THRESHOLD = 0.95;

const SCREENS = [Screen.Desktop, Screen.Phone];
const SSIM_DIGITS = 4;
const HOME_SLUG = 'home';

export type Fidelity = { route: string; screen: Screen; ssim: number; compare: string };

export type Network = { route: string; screen: Screen; audit: Audit };

export type Verification = { fidelity: Fidelity[]; network: Network[]; images: Record<string, Buffer> };

export type VerifyRequest = { origin: string; base: string; routes: string[]; compareDir: string; answersOriginal: (path: string) => Promise<boolean>; pause: () => Promise<void>; say: (line: string) => void };

const slugOf = (route: string): string => (route === '/' ? HOME_SLUG : route.slice(1).replace(/\//g, '_'));

async function compare(judge: Judge, { origin, base, compareDir, pause }: VerifyRequest, route: string, screen: Screen): Promise<{ row: Fidelity; image: Buffer }> {
  const original = await judge.shoot(`${origin}${route}`, screen);
  await pause();
  const mirrored = await judge.shoot(`${base}${route}`, screen);
  const ssim = ssimOf(await judge.lumaOf(original), await judge.lumaOf(mirrored));
  const compare = `${compareDir}/${slugOf(route)}-${VIEWPORT[screen].width}.png`;

  return { row: { route, screen, ssim: Number(ssim.toFixed(SSIM_DIGITS)), compare }, image: await judge.sideBySide(original, mirrored) };
}

async function missingInBoth(missing: string[], answersOriginal: (path: string) => Promise<boolean>): Promise<string[]> {
  const lost: string[] = [];
  for (const entry of missing) {
    if (await answersOriginal(new URL(entry.split(' ')[1]).pathname)) {
      lost.push(entry);
    }
  }

  return lost;
}

export async function verify(judge: Judge, request: VerifyRequest): Promise<Verification> {
  const fidelity: Fidelity[] = [];
  const network: Network[] = [];
  const images: Record<string, Buffer> = {};

  for (const route of request.routes) {
    for (const screen of SCREENS) {
      request.say(`checking ${route} at ${VIEWPORT[screen].width}`);
      const { row, image } = await compare(judge, request, route, screen);
      fidelity.push(row);
      images[row.compare] = image;
      const audit = await judge.audit(`${request.base}${route}`, screen);
      network.push({ route, screen, audit: { ...audit, missing: await missingInBoth(audit.missing, request.answersOriginal) } });
    }
  }

  return { fidelity, network, images };
}
