export type InstallationPage = { id: number; url: string; owner: string };

type Ask = { pages: InstallationPage[]; repo: string; installUrl: string; ownerId: (owner: string) => Promise<number | null> };

export async function installationPageFor({ pages, repo, installUrl, ownerId }: Ask): Promise<string> {
  const owner = repo.split('/')[0].toLowerCase();
  const own = pages.find((page) => page.owner.toLowerCase() === owner);
  if (own) {
    return own.url;
  }

  const id = await ownerId(owner);

  return id ? `${installUrl}?suggested_target_id=${id}` : installUrl;
}
