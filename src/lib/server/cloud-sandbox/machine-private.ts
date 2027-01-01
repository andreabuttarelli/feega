import { COLLECT_CHATS, ENV_EXAMPLES, filesGuard } from './bootstrap';
import type { Run } from './collect';
import { readBase64 } from './copy';
import { isLegacy, LEGACY_PLACE, pathsOf, type Place } from './places';
import { FEEGA_DIR, findPrunes } from '../../../../packages/carry-on/src/project-paths';

export type Private = { list: string; bytes: Uint8Array | null; chats: string | null };

const PRIVATE_DIRS = ['chats', 'attachments', 'talks'];
const MAX_PRIVATE_BYTES = 40_000_000;
const NOTHING = '0';
const MISSED = 'missed';
const WAITING = 'waiting';
const CLEARED = 'cleared';
const NO_CHATS = '{}';
const COUNT = /^\d+$/;

const listScript = (place: Place = LEGACY_PLACE): string => {
  const p = pathsOf(place);
  const dirs = PRIVATE_DIRS.map((dir) => `-path '*/${FEEGA_DIR}/${dir}/*'`).join(' -o ');
  const examples = ENV_EXAMPLES.map((name) => `! -name '${name}'`).join(' ');

  const personal = `if [ "$env" -nt ${p.baseline} ] || git check-ignore -q "$env" || printf '%s\\n' "$carried" | grep -qxF "\${env#./}"; then echo "$env"; fi`;

  return [
    `cd ${p.app}`,
    `carried=$(cut -d' ' -f2- ${p.privateList} 2>/dev/null || true)`,
    `: > ${p.privateList}`,
    `${filesGuard(place)} || { echo ${NOTHING}; exit 0; }`,
    `{ find . -name node_modules -prune -o -type f \\( ${dirs} \\) -print; find . \\( ${findPrunes('.')} \\) -prune -o -type f \\( -name '.env' -o -name '.env.*' \\) ${examples} -print | while IFS= read -r env; do ${personal}; done; } | sed 's|^[.]/||' | sort -u | while IFS= read -r file; do`,
    `  grep -qxF "$(git hash-object "$file") $file" ${p.machineMade} 2>/dev/null || echo "$(stat -c %s "$file") $file"`,
    `done > ${p.privateList}`,
    `[ -s ${p.privateList} ] || { echo ${NOTHING}; exit 0; }`,
    `cut -d' ' -f2- ${p.privateList} | tar czf ${p.private} -T - || exit 1`,
    `stat -c %s ${p.private}`
  ].join('\n');
};

const waitingProbe = (place: Place): string => {
  const p = pathsOf(place);

  return `if ! ${filesGuard(place)} && [ -f ${p.privateList} ] && { [ -s ${p.privateList} ] || [ -f ${p.chats} ]; }; then echo ${WAITING}; fi`;
};

const isWaiting = async (run: Run, place: Place): Promise<boolean> => (await run(waitingProbe(place))).trim() === WAITING;

const sizeScript = (path: string): string => `if [ -f ${path} ]; then stat -c %s ${path}; else echo ${NOTHING}; fi`;

export async function holdsPrivate(run: Run, place: Place = LEGACY_PLACE): Promise<boolean> {
  if (await isWaiting(run, place)) {
    return true;
  }

  const p = pathsOf(place);
  const files = (await run(listScript(place))).trim();
  const chats = (await run(`node -e '${COLLECT_CHATS}' ${p.chats}`)).trim();
  await run(`rm -f ${p.private} ${p.chats}`);

  return files !== NOTHING || chats !== NOTHING;
}

export async function privateOf(run: Run, place: Place = LEGACY_PLACE): Promise<Private | null> {
  const p = pathsOf(place);
  const waiting = await isWaiting(run, place);
  const size = Number((await run(waiting ? sizeScript(p.private) : listScript(place))).trim() || NaN);
  const chatSize = Number((await run(waiting ? sizeScript(p.chats) : `node -e '${COLLECT_CHATS}' ${p.chats}`)).trim() || NaN);
  if (!Number.isFinite(size) || !Number.isFinite(chatSize) || size + chatSize > MAX_PRIVATE_BYTES) {
    return null;
  }

  const list = await run(`cat ${p.privateList}`);
  const bytes = size === 0 ? null : Buffer.from(await readBase64(run, p.private), 'base64');
  const chats = chatSize === 0 ? null : Buffer.from(await readBase64(run, p.chats), 'base64').toString();
  if (!waiting) {
    await run(`rm -f ${p.private} ${p.chats}`);
  }
  const whole = (bytes === null || bytes.length === size) && (chats === null || Buffer.byteLength(chats) === chatSize);

  return whole ? { list, bytes, chats } : null;
}

export async function setAside(run: Run, place: Place): Promise<void> {
  if (isLegacy(place)) {
    throw new Error('cannot set aside the legacy place');
  }

  const p = pathsOf(place);
  if (!(await isWaiting(run, place))) {
    const size = (await run(listScript(place))).trim();
    const chatSize = (await run(`node -e '${COLLECT_CHATS}' ${p.chats}`)).trim();
    if (!COUNT.test(size) || !COUNT.test(chatSize)) {
      throw new Error('could not pack private files');
    }
  }

  const packed = `{ [ ! -s ${p.privateList} ] || tar tzf ${p.private} > /dev/null 2>&1; } && { [ -f ${p.chats} ] || echo '${NO_CHATS}' > ${p.chats}; }`;
  const left = await run(`${packed} || exit 0; rm -rf ${p.app} ${p.files} ${p.machineMade} ${p.bootLog} ${p.log} ${p.stage} ${p.pid} ${p.marks} ${p.baseline}; [ -e ${p.app} ] || ${filesGuard(place)} || echo ${CLEARED}`);
  if (left.trim() !== CLEARED) {
    throw new Error('project files still there');
  }
}

const unpackedCarried = (place: Place): string[] => {
  const p = pathsOf(place);

  return [
    `cd ${p.app}`,
    `[ -f ${p.privateList} ] && [ ! -f ${p.chats} ] || { echo ${MISSED}; exit 0; }`,
    `while IFS=' ' read -r size file; do [ -f "$file" ] && [ "$(stat -c %s "$file")" -ge "$size" ] || echo ${MISSED}; done < ${p.privateList} | head -n 1`
  ];
};

const waitingCarried = (place: Place): string[] => {
  const p = pathsOf(place);

  return [
    `[ -f ${p.privateList} ] && [ -f ${p.chats} ] || { echo ${MISSED}; exit 0; }`,
    `if [ -s ${p.privateList} ]; then`,
    `  [ -f ${p.private} ] || { echo ${MISSED}; exit 0; }`,
    `  listing=$(tar tzf ${p.private} 2>/dev/null) || { echo ${MISSED}; exit 0; }`,
    `  while IFS=' ' read -r size file; do [ -n "$file" ] || continue; printf '%s\\n' "$listing" | grep -qxF -- "$file" || echo ${MISSED}; done < ${p.privateList} | head -n 1`,
    `fi`
  ];
};

export const carriedProbe = (place: Place = LEGACY_PLACE): string => {
  if (place.root === LEGACY_PLACE.root) {
    return unpackedCarried(place).join('\n');
  }

  return [`if ${filesGuard(place)}; then`, ...unpackedCarried(place).map((line) => `  ${line}`), 'else', ...waitingCarried(place).map((line) => `  ${line}`), 'fi'].join('\n');
};

export const carriedAll = (stdout: string): boolean => stdout.trim() !== MISSED;
