export type ProjectHome = { orgId: string };

export async function ownProjectOf<Home extends ProjectHome>(caller: { orgId: string; sandboxId: string }, home: (sandboxId: string) => Promise<Home | null>): Promise<Home | null> {
  const found = await home(caller.sandboxId);

  return found?.orgId === caller.orgId ? found : null;
}
