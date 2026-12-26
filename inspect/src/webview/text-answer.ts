export const TEXT_ANSWER_MS = 3000;

export function textAnswer(lost: (source: string) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  return {
    sent(source: string) {
      clearTimeout(timer);
      timer = setTimeout(() => lost(source), TEXT_ANSWER_MS);
    },
    answered() {
      clearTimeout(timer);
    }
  };
}
