export const CARRY_REF_PREFIX = 'refs/feega/carry/';

const ID_CHARS = 8;
const SEPARATOR = '-';
const NOT_ID = /[^a-z0-9]/g;
const PARSED = new RegExp(`^${CARRY_REF_PREFIX}([a-z0-9]{${ID_CHARS}})${SEPARATOR}([a-z0-9]{${ID_CHARS}})$`);

export type Whose = { person: string; place: string };

export function shortIdOf(id: string): string {
  const short = id.toLowerCase().replace(NOT_ID, '').slice(0, ID_CHARS);
  if (short.length < ID_CHARS) {
    throw new Error(`id too short to name a carry ref: "${id}"`);
  }

  return short;
}

export const carryRefOf = ({ person, place }: Whose): string => `${CARRY_REF_PREFIX}${shortIdOf(person)}${SEPARATOR}${shortIdOf(place)}`;

export const carryPrefixOf = (person: string): string => `${CARRY_REF_PREFIX}${shortIdOf(person)}${SEPARATOR}`;

export function parseCarryRef(ref: string): Whose | null {
  const found = PARSED.exec(ref);

  return found ? { person: found[1], place: found[2] } : null;
}
