import type { Flow } from '../host/flow-record';

const ABSOLUTE = /^https?:\/\//;

export function hostedOrigins(flows: Flow[], hosts: string[]): string[] {
  const urls = flows.flatMap((flow) => [flow.start, ...flow.steps.map((step) => step.url)]);
  const pages = urls.filter((url) => ABSOLUTE.test(url) && URL.canParse(url)).map((url) => new URL(url));

  return [...new Set(pages.filter((page) => hosts.includes(page.host)).map((page) => page.origin))];
}
