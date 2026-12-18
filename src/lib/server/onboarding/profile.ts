import type { SupabaseClient } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';
import { answersOf, type Answers } from '$lib/onboarding/profile';
import { ProductEvent, track } from '$lib/server/product-events/track';

export enum SaveAnswers {
  Saved = 'saved',
  Invalid = 'invalid',
  Unavailable = 'unavailable'
}

type Actor = { userId: string; orgId: string };

type Tracker = typeof track;

const loose = (db: Db) => db as unknown as SupabaseClient;

const stamp = () => ({ onboarding_profile_at: new Date().toISOString() });

export async function profilePending(db: Db, userId: string): Promise<boolean> {
  const { data } = await loose(db).from('profiles').select('onboarding_profile_at').eq('id', userId).maybeSingle();

  return data?.onboarding_profile_at === null;
}

export async function readAnswers(db: Db, userId: string): Promise<Answers | null> {
  const { data } = await loose(db).from('profiles').select('work_role, work_setting, audience, team_size, found_via').eq('id', userId).maybeSingle();

  return answersOf({ role: data?.work_role, setting: data?.work_setting ?? data?.audience, teamSize: data?.team_size, foundVia: data?.found_via });
}

type AnswerInput = { role?: unknown; setting?: unknown; audience?: unknown; teamSize?: unknown; foundVia?: unknown };

export async function saveAnswers(db: Db, actor: Actor, input: AnswerInput, record: Tracker = track): Promise<SaveAnswers> {
  const answers = answersOf(input);
  if (!answers) {
    return SaveAnswers.Invalid;
  }

  await record(ProductEvent.ProfileAnswered, actor, { role: answers.role, setting: answers.setting, team_size: answers.teamSize, found_via: answers.foundVia });

  const { error } = await loose(db)
    .from('profiles')
    .update({ work_role: answers.role, work_setting: answers.setting, team_size: answers.teamSize, found_via: answers.foundVia, ...stamp() })
    .eq('id', actor.userId);

  if (error) {
    console.warn('[onboarding] profile answers not saved', error.message);
    return SaveAnswers.Unavailable;
  }

  return SaveAnswers.Saved;
}

export async function skipProfile(db: Db, actor: Actor, record: Tracker = track): Promise<void> {
  await record(ProductEvent.ProfileSkipped, actor, {});

  const { error } = await loose(db).from('profiles').update(stamp()).eq('id', actor.userId);

  if (error) {
    console.warn('[onboarding] profile skip not saved', error.message);
  }
}
