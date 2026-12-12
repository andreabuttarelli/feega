import type { Flow } from '../host/flow-record';
import { pageOfFile } from '../host/page-route';
import { matchRoute } from '../route-match';

const SOURCE_POSITION = /:\d+:\d+$/;

const passesThrough = (flow: Flow, routes: string[], files: Set<string>): boolean =>
  flow.steps.some((step) => routes.some((route) => matchRoute(route, step.url) !== null) || (step.src !== null && files.has(step.src.replace(SOURCE_POSITION, ''))));

export function touchedFlows(flows: Flow[], files: string[]): string[] {
  const routes = files.flatMap((file) => pageOfFile(file)?.route ?? []);
  const edited = new Set(files);

  return flows.filter((flow) => passesThrough(flow, routes, edited)).map((flow) => flow.slug);
}
