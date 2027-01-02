export function takeOnce() {
  let last: string | null = null;

  return (key: string | null): boolean => {
    if (!key || key === last) {
      return false;
    }
    last = key;

    return true;
  };
}
