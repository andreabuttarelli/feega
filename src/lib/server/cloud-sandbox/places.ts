export type Place = { root: string; port: number };

const LEGACY_ROOT = '/vercel';
const PROJECTS_ROOT = '/vercel/projects';
const FIRST_PORT = 4701;
const LAST_PORT = 4799;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const LEGACY_PLACE: Place = { root: LEGACY_ROOT, port: FIRST_PORT };

export function placeOf(projectId: string, port: number): Place {
  if (!UUID.test(projectId)) {
    throw new Error(`places: project id is not a UUID: ${projectId}`);
  }
  if (!Number.isInteger(port) || port < FIRST_PORT || port > LAST_PORT) {
    throw new Error(`places: port is out of range: ${port}`);
  }

  return { root: `${PROJECTS_ROOT}/${projectId}`, port };
}

export const isLegacy = ({ root }: Place): boolean => root === LEGACY_ROOT;

export const makeRoot = (place: Place): string[] => (isLegacy(place) ? [] : [`mkdir -p ${place.root}`]);

export function pathsOf(place: Place) {
  const { root } = place;
  const copy = isLegacy(place) ? '/tmp/feega-copy' : `${root}/.feega-copy`;

  return {
    app: `${root}/app`,
    credential: `${root}/.feega-credential`,
    stage: `${root}/.feega-stage`,
    baseline: `${root}/.feega-baseline`,
    machineMade: `${root}/.feega-machine-made`,
    files: `${root}/.feega-files`,
    private: `${root}/.feega-private.tgz`,
    privateList: `${root}/.feega-private.list`,
    chats: `${root}/.feega-chats.json`,
    pid: `${root}/feega.pid`,
    log: `${root}/feega.log`,
    marks: `${root}/.feega-marks`,
    usual: `${root}/.feega-usual`,
    rejoin: `${root}/.feega-rejoin`,
    envPrint: `${root}/.feega-env-print`,
    siteLine: `${root}/.feega-site-line`,
    bootLog: `${root}/boot.log`,
    repoArchive: `${root}/repo.tgz`,
    oldArchive: `${root}/old-base.tgz`,
    restored: `${root}/.feega-restored`,
    restoreDir: `${root}/restore`,
    appFile: `${root}/.feega-app`,
    envReport: `${root}/.feega-env`,
    rebuildMark: `${root}/.feega-rebuild-of`,
    settleScript: `${root}/.feega-settle.sh`,
    settlePid: `${root}/.feega-settle.pid`,
    settled: `${root}/.feega-settled`,
    updateOldArchive: `${root}/update-old.tgz`,
    updateNewArchive: `${root}/update-new.tgz`,
    updateOldShas: `${root}/update-old-shas.json`,
    updateDelta: `${root}/update-delta.json`,
    updateDir: `${root}/update`,
    copyArchive: `${copy}.tgz`,
    copyList: `${copy}.list`,
    copyHeld: `${copy}.held`
  };
}

export type ProjectPaths = ReturnType<typeof pathsOf>;
