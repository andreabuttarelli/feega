export class Cannot extends Error {}

export const cannot = (reason: string): never => {
  throw new Cannot(reason);
};
