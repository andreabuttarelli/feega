type Kept = { answer: Promise<boolean>; at: number };

export function rememberedCheck(check: () => Promise<boolean>, clock: () => number, retryMs: number): () => Promise<boolean> {
  let kept: Kept | null = null;
  let settled: boolean | null = null;

  const fresh = () => kept !== null && (settled !== false || clock() - kept.at < retryMs);

  return () => {
    if (kept && fresh()) {
      return kept.answer;
    }
    settled = null;
    const answer = check().then((works) => ((settled = works), works));
    kept = { answer, at: clock() };

    return answer;
  };
}
