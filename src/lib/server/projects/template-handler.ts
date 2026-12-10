import { json } from '@sveltejs/kit';
import { projectFiles } from '../../../../cli/lib/scaffold/project-files';
import { draftOfParams } from '$lib/projects/draft';
import { templateCatalog } from './template-catalog';

enum Http {
  BadRequest = 400,
  ServerError = 500
}

export async function templateHandler(url: URL): Promise<Response> {
  const draft = draftOfParams(url.searchParams);
  if (!draft) {
    return json({ error: 'bad-request' }, { status: Http.BadRequest });
  }

  const composed = await projectFiles({ ...draft, catalog: await templateCatalog() });
  if (!composed.ok) {
    return json({ error: 'bad-template', message: composed.reason }, { status: Http.ServerError });
  }

  return json({ files: composed.files });
}
