import { parseCarryRef, shortIdOf } from './ref';

const SUFFIX = '.json.gz';
const SEPARATOR = '-';
const NAME = 'carry';

type Where = { orgId: string; projectId: string };

export const carryCopyPrefix = ({ orgId, projectId, person }: Where & { person: string }): string => `${orgId}/${projectId}/${NAME}${SEPARATOR}${shortIdOf(person)}${SEPARATOR}`;

export function carryCopyPath({ orgId, projectId, ref }: Where & { ref: string }): string | null {
  const parsed = parseCarryRef(ref);

  return parsed ? `${orgId}/${projectId}/${NAME}${SEPARATOR}${parsed.person}${SEPARATOR}${parsed.place}${SUFFIX}` : null;
}
