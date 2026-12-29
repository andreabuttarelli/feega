import type { FeegoLook } from '../../../packages/faces/src';

export function dresser(save: (look: FeegoLook) => Promise<void>, show: (look: FeegoLook | undefined) => void, fail: (failure: string) => void) {
  let latest = 0;
  let saved: FeegoLook | undefined;

  return (look: FeegoLook): Promise<void> => {
    const turn = ++latest;
    show(look);
    fail('');

    return save(look).then(
      () => {
        saved = look;
      },
      (error) => {
        if (turn !== latest) {
          return;
        }

        show(saved);
        fail(String(error.message ?? error));
      }
    );
  };
}
