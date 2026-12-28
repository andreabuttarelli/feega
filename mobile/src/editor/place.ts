import type { Proposal } from '../transport/types';

const PARAM = 'back';
const LEFT_BY_ENCODING = /[!'()*~]/g;

const strict = (text: string) => encodeURIComponent(text).replace(LEFT_BY_ENCODING, (char) => `%${char.charCodeAt(0).toString(16)}`);

export function lastRouteOf(proposals: Proposal[], chat: string): string | undefined {
  const routes = proposals.filter((one) => one.chat === chat && one.route.startsWith('/'));

  return routes.at(-1)?.route;
}

export function placeBack(route: string | undefined): string {
  if (!route || !route.startsWith('/')) {
    return '';
  }

  return `${PARAM}=${strict(JSON.stringify({ route, board: null, lost: [] }))}`;
}

export function moveScript(keptRoute: string | undefined, wanted: string | undefined): string | undefined {
  if (!wanted || wanted === keptRoute) {
    return undefined;
  }

  return `location.hash=${JSON.stringify(placeBack(wanted))};true;`;
}
