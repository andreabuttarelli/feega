import type { SupabaseClient } from '@supabase/supabase-js';

export type BoundProject = { id: string; repo: string | null; createdBy: string | null };

export type Claim = { userId: string; repo: string | null };

export const BINDING_MISMATCH = 'project_repo_mismatch';

export const MISMATCH_MESSAGE = "This session's repo is not the repo of the Feega project, so it was not linked. Open the project from its own repo and share again.";

export async function boundProject(db: SupabaseClient, orgId: string, id: string): Promise<BoundProject | null> {
  const { data } = await db.from('team_projects').select('id, repo, created_by').eq('id', id).eq('org_id', orgId).maybeSingle();
  if (!data) {
    return null;
  }

  const row = data as { id: string; repo: string | null; created_by: string | null };

  return { id: row.id, repo: row.repo, createdBy: row.created_by };
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export enum Binding {
  Bound = 'bound',
  Unbound = 'unbound',
  Mismatch = 'mismatch'
}

export function bindingOf(project: BoundProject, { userId, repo }: Claim): Binding {
  if (repo !== null && project.repo !== null) {
    return same(project.repo, repo) ? Binding.Bound : Binding.Mismatch;
  }
  if (repo !== null) {
    return Binding.Mismatch;
  }

  return project.repo === null && project.createdBy === userId ? Binding.Bound : Binding.Unbound;
}
