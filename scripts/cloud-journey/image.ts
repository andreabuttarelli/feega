export type Image = { template: string; hostPackage: string };

const FULL_NAME = /^feega-base-/;

export function imageOf(template: string, hostPackage?: string): Image {
  if (!FULL_NAME.test(template)) {
    return { template: `feega-base-0-9-1-${template}`, hostPackage: hostPackage ?? `/vercel/feega-host-0.9.1-${template}.tgz` };
  }
  if (!hostPackage) {
    throw new Error(`template ${template} needs its tarball in JOURNEY_HOST_PACKAGE`);
  }

  return { template, hostPackage };
}
