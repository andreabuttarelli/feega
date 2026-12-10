import { fail } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import type { Db } from '$lib/server/db/client';
import { NAME_MAX_CHARS } from '$lib/onboarding/limits';
import { readAvatar } from '$lib/server/profile/avatar-file';
import { dropAvatarsExcept, putAvatar } from '$lib/server/repos/avatars';
import { saveNameParts, saveUploadedAvatar } from '$lib/server/repos/profiles';

const UNAUTHORIZED = 401;
const BAD_REQUEST = 400;

type Ev = RequestEvent;

const cleaned = (value: FormDataEntryValue | null) => String(value ?? '').trim().slice(0, NAME_MAX_CHARS);

async function signedIn({ locals }: Ev) {
  const { user } = await locals.safeGetSession();

  return user ? { db: locals.supabase as Db, userId: user.id } : null;
}

export async function updateProfile(event: Ev) {
  const who = await signedIn(event);
  if (!who) {
    return fail(UNAUTHORIZED, { error: 'unauthorized' });
  }

  const form = await event.request.formData();
  await saveNameParts(who.db, who.userId, { firstName: cleaned(form.get('firstName')), lastName: cleaned(form.get('lastName')) });

  return { profileSaved: true };
}

export async function uploadProfileAvatar(event: Ev) {
  const who = await signedIn(event);
  if (!who) {
    return fail(UNAUTHORIZED, { error: 'unauthorized' });
  }

  const read = await readAvatar((await event.request.formData()).get('avatar'));
  if (!read.ok) {
    return fail(BAD_REQUEST, { error: read.fault });
  }

  const stored = await putAvatar(who.db, who.userId, read);
  await saveUploadedAvatar(who.db, who.userId, stored.url);
  await dropAvatarsExcept(who.db, who.userId, stored.path);

  return { avatarUploaded: true };
}

export async function removeProfileAvatar(event: Ev) {
  const who = await signedIn(event);
  if (!who) {
    return fail(UNAUTHORIZED, { error: 'unauthorized' });
  }

  await saveUploadedAvatar(who.db, who.userId, null);
  await dropAvatarsExcept(who.db, who.userId, null);

  return { avatarRemoved: true };
}
