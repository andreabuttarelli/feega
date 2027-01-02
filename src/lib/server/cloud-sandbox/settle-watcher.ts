import { LEGACY_PLACE, pathsOf, type Place, makeRoot } from './places';
import { findPrunes } from '../../../../packages/carry-on/src/project-paths';

const SETTLED_PATH = '/api/v1/cloud/sandbox/settled';
const POST_TIMEOUT_SECONDS = 30;

export const SETTLE_POLL_SECONDS = 3;
export const SETTLE_QUIET_SECONDS = 5;

export type Timing = { pollSeconds: number; quietSeconds: number };

const loopOf = (origin: string, { pollSeconds, quietSeconds }: Timing, place: Place): string => {
  const p = pathsOf(place);
  const pruned = findPrunes(p.app);
  const changed = (test: string) => `find ${p.app} \\( ${pruned} \\) -prune -o -type f ${test} -print -quit 2>/dev/null`;

  return [
    `[ -f ${p.settled} ] || touch ${p.settled}`,
    'while true; do',
    `  sleep ${pollSeconds}`,
    `  [ -n "$(${changed(`-newer ${p.settled}`)})" ] || continue`,
    `  [ -z "$(${changed(`-newermt '${quietSeconds} seconds ago'`)})" ] || continue`,
    `  token=$(sed -n 's/.*"token":"\\([^"]*\\)".*/\\1/p' ${p.credential} 2>/dev/null)`,
    '  [ -n "$token" ] || continue',
    `  touch ${p.settled}.next`,
    `  curl -fsS -m ${POST_TIMEOUT_SECONDS} -X POST -H "authorization: Bearer $token" "${origin}${SETTLED_PATH}" > /dev/null 2>&1 && mv ${p.settled}.next ${p.settled}`,
    'done'
  ].join('\n');
};

export function settleWatcher(origin: string, timing: Timing = { pollSeconds: SETTLE_POLL_SECONDS, quietSeconds: SETTLE_QUIET_SECONDS }, place: Place = LEGACY_PLACE): string {
  const p = pathsOf(place);

  return [
    ...makeRoot(place),
    `if [ -f ${p.settlePid} ] && ps -p "$(cat ${p.settlePid})" -o args= 2>/dev/null | grep -q "$(basename ${p.settleScript})"; then exit 0; fi`,
    `cat > ${p.settleScript} <<'FEEGA_SETTLE'`,
    loopOf(origin, timing, place),
    'FEEGA_SETTLE',
    `nohup bash ${p.settleScript} > /dev/null 2>&1 &`,
    `echo $! > ${p.settlePid}`
  ].join('\n');
}
