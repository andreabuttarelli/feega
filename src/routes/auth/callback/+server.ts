import { randomUUID } from 'node:crypto';
import { redirect } from '@sveltejs/kit';
import { createAdminClient } from '$lib/server/supabase-admin';
import { emailUnproven, linkedToProvider } from '$lib/server/auth/old-account';
import { markProven } from '$lib/server/auth/signup-adapters';
import { BLOCKED_SIGNUP_MESSAGE } from '$lib/server/email-policy/domain-policy';
import { inviteTokenIn, landingPath } from '$lib/server/tenancy/landing';
import { SIGN_IN_ERROR_PARAM, SignInError } from '../../login/sign-in-error';
import { RETURN_PARAM, returnPathOf } from '$lib/return-path';
import type { RequestHandler } from './$types';

// Scambia il codice del magic link / OAuth per una sessione, poi instrada. Le destinazioni sono
// tre: chi stava facendo altro (consenso OAuth, login del CLI) torna lì, tutti gli altri alla
// propria tela — che apre da sé, senza parametri da portarsi dietro.
export const GET: RequestHandler = async ({ url, cookies, locals: { supabase, db } }) => {
  if (url.searchParams.has(SIGN_IN_ERROR_PARAM)) {
    const blocked = url.searchParams.get('error_description')?.includes(BLOCKED_SIGNUP_MESSAGE);
    throw redirect(303, `/login?${SIGN_IN_ERROR_PARAM}=${blocked ? SignInError.BlockedDomain : SignInError.OAuth}`);
  }

  const code = url.searchParams.get('code');
  if (!code) {
    throw redirect(303, '/login');
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    throw redirect(303, '/login?error=link');
  }
  const user = data?.user;
  if (user && emailUnproven(user) && linkedToProvider(user)) {
    await markProven(createAdminClient(), user.id, { password: randomUUID() + randomUUID() }).catch(() => undefined);
  }

  const cliPort = url.searchParams.get('cli_port') ?? '';
  const cliState = url.searchParams.get('cli_state') ?? '';
  if (cliPort) {
    throw redirect(
      303,
      `/cli/callback?cli_port=${encodeURIComponent(cliPort)}&cli_state=${encodeURIComponent(cliState)}`
    );
  }

  const dbClient = user ? await db() : null;
  if (!user || !dbClient) {
    throw redirect(303, '/login');
  }
  throw redirect(303, returnPathOf(url.searchParams.get(RETURN_PARAM)) ?? (await landingPath(dbClient, user, cookies, inviteTokenIn(url.searchParams))));
};
