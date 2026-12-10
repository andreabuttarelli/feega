export type FirstReply = { status: number; type: string };

export async function firstReply(url: string, waitMs: number): Promise<FirstReply | null> {
  const request = fetch(url, { headers: { accept: 'text/html' } })
    .then(async (reply) => {
      const answer = { status: reply.status, type: reply.headers.get('content-type') ?? '' };
      await reply.arrayBuffer().catch(() => undefined);

      return answer;
    })
    .catch(() => null);
  const timer = new Promise<null>((done) => setTimeout(() => done(null), waitMs).unref());

  return Promise.race([request, timer]);
}
