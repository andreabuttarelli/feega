import { APP_DIR, CREDENTIAL_FILE } from './bootstrap';
import { findPrunes } from '../../../../packages/carry-on/src/project-paths';

const WATCHER_FILE = '/vercel/.feega-settle.sh';
const WATCHER_PID = '/vercel/.feega-settle.pid';
const MARK_FILE = '/vercel/.feega-settled';
const SETTLED_PATH = '/api/v1/cloud/sandbox/settled';
const POST_TIMEOUT_SECONDS = 30;

export const SETTLE_POLL_SECONDS = 3;
export const SETTLE_QUIET_SECONDS = 5;

export type Timing = { pollSeconds: number; quietSeconds: number };

const loopOf = (origin: string, { pollSeconds, quietSeconds }: Timing): string => {
  const pruned = findPrunes(APP_DIR);
  const changed = (test: string) => `find ${APP_DIR} \\( ${pruned} \\) -prune -o -type f ${test} -print -quit 2>/dev/null`;

  return [
    `[ -f ${MARK_FILE} ] || touch ${MARK_FILE}`,
    'while true; do',
    `  sleep ${pollSeconds}`,
    `  [ -n "$(${changed(`-newer ${MARK_FILE}`)})" ] || continue`,
    `  [ -z "$(${changed(`-newermt '${quietSeconds} seconds ago'`)})" ] || continue`,
    `  token=$(sed -n 's/.*"token":"\\([^"]*\\)".*/\\1/p' ${CREDENTIAL_FILE} 2>/dev/null)`,
    '  [ -n "$token" ] || continue',
    `  touch ${MARK_FILE}.next`,
    `  curl -fsS -m ${POST_TIMEOUT_SECONDS} -X POST -H "authorization: Bearer $token" "${origin}${SETTLED_PATH}" > /dev/null 2>&1 && mv ${MARK_FILE}.next ${MARK_FILE}`,
    'done'
  ].join('\n');
};

export function settleWatcher(origin: string, timing: Timing = { pollSeconds: SETTLE_POLL_SECONDS, quietSeconds: SETTLE_QUIET_SECONDS }): string {
  return [
    `if [ -f ${WATCHER_PID} ] && ps -p "$(cat ${WATCHER_PID})" -o args= 2>/dev/null | grep -q "$(basename ${WATCHER_FILE})"; then exit 0; fi`,
    `cat > ${WATCHER_FILE} <<'FEEGA_SETTLE'`,
    loopOf(origin, timing),
    'FEEGA_SETTLE',
    `nohup bash ${WATCHER_FILE} > /dev/null 2>&1 &`,
    `echo $! > ${WATCHER_PID}`
  ].join('\n');
}
