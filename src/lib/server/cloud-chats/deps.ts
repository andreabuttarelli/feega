import type { OrgAction } from '$lib/org-roles';
import { authenticate } from '$lib/server/cli-auth';
import { openProject } from '$lib/server/cloud/project-access';
import type { AccessGate, ChatDeps, ProjectAccess } from './ports';
import { pictureKey, pictureStore } from './picture-deps';
import { chatsDb } from './service-db';
import { supabaseChats } from './store-db';

const gate: AccessGate = {
  async identify(request: Request): Promise<string | Response> {
    const { user, error } = await authenticate(request);

    return error ?? user.id;
  },

  async open(token: string, projectId: string, action: OrgAction): Promise<ProjectAccess | Response> {
    const opened = await openProject(token, projectId, action);
    if (opened instanceof Response) {
      return opened;
    }

    return {
      userId: opened.user.id,
      role: opened.role,
      project: {
        id: opened.project.id,
        orgId: opened.project.orgId,
        personalOf: opened.project.personalOf ?? null
      }
    };
  }
};

export const chatDeps = (): ChatDeps => ({
  key: pictureKey,
  store: () => supabaseChats(chatsDb()),
  pictures: pictureStore,
  gate,
  now: () => new Date().toISOString()
});
