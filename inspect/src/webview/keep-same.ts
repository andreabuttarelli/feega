export const sameContent = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export function keepSame<T>() {
  let last: T | undefined;

  return (next: T): T => {
    last = last !== undefined && sameContent(last, next) ? last : next;

    return last;
  };
}
