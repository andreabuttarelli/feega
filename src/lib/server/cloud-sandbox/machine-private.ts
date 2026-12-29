import { APP_DIR, BASELINE_FILE, CHATS_FILE, COLLECT_CHATS, ENV_EXAMPLES, MACHINE_MADE_FILE, PRIVATE_FILE, PRIVATE_LIST, filesGuard } from './bootstrap';
import type { Run } from './collect';
import { readBase64 } from './copy';
import { FEEGA_DIR, findPrunes } from '../../../../packages/carry-on/src/project-paths';

export type Private = { list: string; bytes: Uint8Array | null; chats: string | null };

const PRIVATE_DIRS = ['chats', 'attachments', 'talks'];
const MAX_PRIVATE_BYTES = 40_000_000;
const NOTHING = '0';
const MISSED = 'missed';

const listScript = (): string => {
  const dirs = PRIVATE_DIRS.map((dir) => `-path '*/${FEEGA_DIR}/${dir}/*'`).join(' -o ');
  const examples = ENV_EXAMPLES.map((name) => `! -name '${name}'`).join(' ');

  const personal = `if [ "$env" -nt ${BASELINE_FILE} ] || git check-ignore -q "$env" || printf '%s\\n' "$carried" | grep -qxF "\${env#./}"; then echo "$env"; fi`;

  return [
    `cd ${APP_DIR}`,
    `carried=$(cut -d' ' -f2- ${PRIVATE_LIST} 2>/dev/null || true)`,
    `: > ${PRIVATE_LIST}`,
    `${filesGuard()} || { echo ${NOTHING}; exit 0; }`,
    `{ find . -name node_modules -prune -o -type f \\( ${dirs} \\) -print; find . \\( ${findPrunes('.')} \\) -prune -o -type f \\( -name '.env' -o -name '.env.*' \\) ${examples} -print | while IFS= read -r env; do ${personal}; done; } | sed 's|^[.]/||' | sort -u | while IFS= read -r file; do`,
    `  grep -qxF "$(git hash-object "$file") $file" ${MACHINE_MADE_FILE} 2>/dev/null || echo "$(stat -c %s "$file") $file"`,
    `done > ${PRIVATE_LIST}`,
    `[ -s ${PRIVATE_LIST} ] || { echo ${NOTHING}; exit 0; }`,
    `cut -d' ' -f2- ${PRIVATE_LIST} | tar czf ${PRIVATE_FILE} -T - || exit 1`,
    `stat -c %s ${PRIVATE_FILE}`
  ].join('\n');
};

export async function holdsPrivate(run: Run): Promise<boolean> {
  const files = (await run(listScript())).trim();
  const chats = (await run(`node -e '${COLLECT_CHATS}' ${CHATS_FILE}`)).trim();
  await run(`rm -f ${PRIVATE_FILE} ${CHATS_FILE}`);

  return files !== NOTHING || chats !== NOTHING;
}

export async function privateOf(run: Run): Promise<Private | null> {
  const size = Number((await run(listScript())).trim() || NaN);
  const chatSize = Number((await run(`node -e '${COLLECT_CHATS}' ${CHATS_FILE}`)).trim() || NaN);
  if (!Number.isFinite(size) || !Number.isFinite(chatSize) || size + chatSize > MAX_PRIVATE_BYTES) {
    return null;
  }

  const list = await run(`cat ${PRIVATE_LIST}`);
  const bytes = size === 0 ? null : Buffer.from(await readBase64(run, PRIVATE_FILE), 'base64');
  const chats = chatSize === 0 ? null : Buffer.from(await readBase64(run, CHATS_FILE), 'base64').toString();
  await run(`rm -f ${PRIVATE_FILE} ${CHATS_FILE}`);
  const whole = (bytes === null || bytes.length === size) && (chats === null || Buffer.byteLength(chats) === chatSize);

  return whole ? { list, bytes, chats } : null;
}

export const carriedProbe = (): string =>
  [
    `cd ${APP_DIR}`,
    `[ -f ${PRIVATE_LIST} ] && [ ! -f ${CHATS_FILE} ] || { echo ${MISSED}; exit 0; }`,
    `while IFS=' ' read -r size file; do [ -f "$file" ] && [ "$(stat -c %s "$file")" -ge "$size" ] || echo ${MISSED}; done < ${PRIVATE_LIST} | head -n 1`
  ].join('\n');

export const carriedAll = (stdout: string): boolean => stdout.trim() !== MISSED;
