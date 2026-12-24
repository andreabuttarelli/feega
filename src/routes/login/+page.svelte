<script lang="ts">
  import PageTitle from '$lib/components/PageTitle.svelte';
  import FeegaMark from '$lib/components/FeegaMark.svelte';
  import Wordmark from '$lib/components/app/Wordmark.svelte';
  import { TitleSize } from '$lib/components/page-title';
  import { onMount, tick } from 'svelte';
  import { enhance } from '$app/forms';
  import { page } from '$app/stores';
  import { _, locale } from 'svelte-i18n';
  import { detectInAppBrowser, androidIntentUrl, guideFor, type InAppBrowser } from '$lib/in-app-browser';
  import { sanitizeWebsiteParam } from '$lib/website-param';
  import { legalHref } from '$lib/legal-links';
  import { nativeAppleSignIn, NativeAppleOutcome, type AppleIdToken } from '$lib/apple-sign-in/native';
  import { nativeBridge } from '$lib/native-bridge';
  import { nativeKeys } from '$lib/native-keys';
  import TurnstileWidget from '$lib/components/TurnstileWidget.svelte';
  import { INVITE_ERROR_TEXT, type InviteError } from '$lib/team/invite-errors';
  let { form, data } = $props();
  let loading = $state(false);
  let showPassword = $state(false);
  let challengeResets = $state(0);

  // Auth mode: sign-in (default), sign-up, or forgot-password.
  // Homepage/ads URL CTAs and pricing plan CTAs land on create-account (server sets preferSignup).
  type Mode = 'signin' | 'signup' | 'forgot';
  let mode = $state<Mode>(data.preferSignup ? 'signup' : 'signin');
  // When the user switches to forgot-password, don't yank them back to signup on URL sync.
  let modeLocked = $state(false);
  const formAction = $derived(mode === 'forgot' ? '?/reset' : mode === 'signup' ? '?/signup' : '?/login');

  // Keep signup when arriving via CTA params (also covers same-route search-param navigations
  // that reuse the page component without re-running $state initializers).
  $effect(() => {
    if (modeLocked || !data.preferSignup) return;
    mode = 'signup';
  });

  let inApp = $state<InAppBrowser | null>(null);
  let showOpenInBrowser = $state(false);
  let copied = $state(false);

  onMount(() => {
    if (data.autoProvider) {
      (document.getElementById(`oauth-${data.autoProvider}`) as HTMLFormElement | null)?.requestSubmit();
    }

    const detected = detectInAppBrowser();
    if (detected.isInApp) {
      inApp = detected;
      if (mode === 'signin') mode = 'signup';
    }
  });

  function setMode(next: Mode) {
    mode = next;
    modeLocked = next === 'forgot' || next === 'signin';
  }

  function handleOAuthInApp(e: Event): boolean {
    if (!inApp?.isInApp) {
      return false;
    }

    e.preventDefault();
    showOpenInBrowser = true;
    return true;
  }

  function startOAuth(e: Event) {
    if (handleOAuthInApp(e)) {
      return;
    }
    loading = true;
  }

  let appleIdTokenForm = $state<HTMLFormElement | null>(null);
  let appleIdToken = $state<AppleIdToken | null>(null);

  async function startApple(e: Event) {
    const authorize = nativeBridge(window, nativeKeys())?.appleAuthorize ?? null;
    if (!authorize) {
      startOAuth(e);
      return;
    }

    e.preventDefault();
    loading = true;
    const outcome = await nativeAppleSignIn({
      authorize,
      submitIdToken: async (credentials) => {
        appleIdToken = credentials;
        await tick();
        appleIdTokenForm?.requestSubmit();
      }
    });
    loading = outcome === NativeAppleOutcome.Submitted;
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
    }
  }

  // When arriving from a /pricing plan CTA or the homepage URL CTA we carry the intent
  // (+ plan/cycle/website) through the magic-link round-trip, so after sign-in the user
  // lands straight in new-brand onboarding.
  const guide = $derived(inApp ? guideFor(inApp) : null);
  const oauthLabel = (label: string) => (inApp?.isInApp ? $_('login.inapp.title') : label);

  const startFlow = $derived($page.url.searchParams.get('next') === 'onboarding');
  const websiteParam = $derived(sanitizeWebsiteParam($page.url.searchParams.get('website')));

  // CLI login: opened by the feega CLI. Show a consent notice and carry the port/state through.
  const cliPort = $derived(data.cliPort ?? '');
  const cliState = $derived(data.cliState ?? '');

  const inviteToken = $derived(data.inviteToken ?? '');
  const inviteError = $derived(data.inviteError ? INVITE_ERROR_TEXT[data.inviteError as InviteError] : '');

  const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function legalLink(href: string, label: string): string {
    return `<a href="${href}" target="_blank" rel="noopener">${label}</a>`;
  }
</script>

<svelte:head>
  <title>
    {mode === 'signup' ? $_('meta.login.titleSignup') : $_('meta.login.titleSignin')}
  </title>
</svelte:head>

<main class="page">
    <div class="form-inner">
      <a class="lockup" href="/" aria-label="feega"><FeegaMark size={24} /><Wordmark /></a>
      <div class="card">
      {#if cliPort}
        <div class="cli-notice">
          <span class="cli-icon" aria-hidden="true">⌘</span>
          <span>feega CLI sta richiedendo accesso al tuo account</span>
        </div>
      {/if}

      {#if inviteError}
        <p class="err invite-err" role="alert">{inviteError}</p>
        {#if data.homeHref}<p class="toggle"><a class="textlink" href={data.homeHref}>Continue to your workspace</a></p>{/if}
      {:else if inviteToken}
        <p class="sub invite-notice">You've been invited to a workspace. Sign in or create an account with the invited email to join.</p>
      {/if}

      {#if data.guestHref}
        <p class="sub" data-testid="guest-notice">Opening a shared link. You can view it as a guest, or sign in to edit.</p>
        <p class="toggle"><a class="textlink" data-testid="guest-not-now" href={data.guestHref} data-sveltekit-reload>Not now</a></p>
      {/if}

      {#if data.signInError}
        <p class="err" role="alert">{$_('login.error.' + data.signInError)}</p>
      {/if}

      {#if form?.reset || form?.confirmSent}
        <PageTitle size={TitleSize.Small} text={$_(form.confirmSent ? 'login.confirm.sentTitle' : 'login.reset.sentTitle')} />
        <p class="sub">{@html $_(form.confirmSent ? 'login.confirm.sentSub' : 'login.reset.sentSub', { values: { email: '<b>' + escapeHtml(form.email ?? '') + '</b>' } })}</p>
        <p class="toggle"><a class="textlink" href="/login">{$_('login.forgot.back')}</a></p>
      {:else}
        {#if mode === 'forgot'}
          <PageTitle size={TitleSize.Small} text={$_('login.forgot.title')} />
          <p class="sub">{$_('login.forgot.sub')}</p>
        {:else if mode === 'signup'}
          {#if startFlow}
            <PageTitle size={TitleSize.Small} text={$_('login.start.title')} />
            <p class="sub">{$_('login.start.sub')}</p>
          {:else}
            <PageTitle size={TitleSize.Small} text={$_('login.signup.title')} />
            <p class="sub">{$_('login.signup.sub')}</p>
          {/if}
        {:else}
          <PageTitle size={TitleSize.ScreenReader} text={$_('login.signin.title')} />
        {/if}
        {#if mode !== 'forgot'}
        {#if data.appleSignIn}
        <form method="POST" action="?/apple" class="form oauth-form" onsubmit={startApple}>
          {#if cliPort}<input type="hidden" name="cli_port" value={cliPort} />{/if}
          {#if cliState}<input type="hidden" name="cli_state" value={cliState} />{/if}
          {#if inviteToken}<input type="hidden" name="invite_token" value={inviteToken} />{/if}
          {#if startFlow}<input type="hidden" name="next" value="onboarding" />{:else if data.returnTo}<input type="hidden" name="next" value={data.returnTo} />{/if}
          {#if websiteParam}<input type="hidden" name="website" value={websiteParam} />{/if}
          <button type="submit" class="oauth apple" disabled={loading}>
            <svg class="gh" viewBox="0 0 17 20" width="16" height="19" aria-hidden="true">
              <path fill="currentColor" d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.5 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4 1-1.4 1.3-2.7 1.4-2.8-.1 0-2.6-1-2.6-4ZM11.6 3c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4Z" />
            </svg>
            {oauthLabel($_('login.form.apple'))}
          </button>
        </form>
        {/if}

        <form method="POST" action="?/google" id="oauth-google" class="form oauth-form" onsubmit={startOAuth}>
          {#if cliPort}<input type="hidden" name="cli_port" value={cliPort} />{/if}
          {#if cliState}<input type="hidden" name="cli_state" value={cliState} />{/if}
          {#if inviteToken}<input type="hidden" name="invite_token" value={inviteToken} />{/if}
          {#if startFlow}<input type="hidden" name="next" value="onboarding" />{:else if data.returnTo}<input type="hidden" name="next" value={data.returnTo} />{/if}
          {#if websiteParam}<input type="hidden" name="website" value={websiteParam} />{/if}
          <button type="submit" class="oauth" disabled={loading}>
            <svg class="gh" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
              <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.71-1.57 2.68-3.89 2.68-6.62Z" />
              <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
              <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z" />
              <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.42 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
            </svg>
            {oauthLabel($_('login.form.google'))}
          </button>
        </form>

        <form method="POST" action="?/github" id="oauth-github" class="form oauth-form" onsubmit={startOAuth}>
          {#if cliPort}<input type="hidden" name="cli_port" value={cliPort} />{/if}
          {#if cliState}<input type="hidden" name="cli_state" value={cliState} />{/if}
          {#if inviteToken}<input type="hidden" name="invite_token" value={inviteToken} />{/if}
          {#if startFlow}<input type="hidden" name="next" value="onboarding" />{:else if data.returnTo}<input type="hidden" name="next" value={data.returnTo} />{/if}
          {#if websiteParam}<input type="hidden" name="website" value={websiteParam} />{/if}
          <button type="submit" class="oauth" disabled={loading}>
            <svg class="gh" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
              <path
                fill="currentColor"
                d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
              />
            </svg>
            {oauthLabel($_('login.form.github'))}
          </button>
        </form>

        {#if data.appleSignIn}
        <form method="POST" action="?/appleIdToken" class="apple-id-token" bind:this={appleIdTokenForm}>
          {#if cliPort}<input type="hidden" name="cli_port" value={cliPort} />{/if}
          {#if cliState}<input type="hidden" name="cli_state" value={cliState} />{/if}
          {#if inviteToken}<input type="hidden" name="invite_token" value={inviteToken} />{/if}
          {#if startFlow}<input type="hidden" name="next" value="onboarding" />{:else if data.returnTo}<input type="hidden" name="next" value={data.returnTo} />{/if}
          {#if websiteParam}<input type="hidden" name="website" value={websiteParam} />{/if}
          <input type="hidden" name="token" value={appleIdToken?.token ?? ''} />
          <input type="hidden" name="nonce" value={appleIdToken?.nonce ?? ''} />
        </form>
        {/if}

        <div class="divider"><span>{$_('login.form.or')}</span></div>
        {/if}

        <form
          method="POST"
          action={formAction}
          class="form email-form"
          use:enhance={() => {
            loading = true;
            return async ({ update }) => {
              await update();
              loading = false;
              challengeResets += 1;
            };
          }}
        >
          {#if cliPort}<input type="hidden" name="cli_port" value={cliPort} />{/if}
          {#if cliState}<input type="hidden" name="cli_state" value={cliState} />{/if}
          {#if inviteToken}<input type="hidden" name="invite_token" value={inviteToken} />{/if}
          {#if startFlow}<input type="hidden" name="next" value="onboarding" />{:else if data.returnTo}<input type="hidden" name="next" value={data.returnTo} />{/if}
          {#if websiteParam}<input type="hidden" name="website" value={websiteParam} />{/if}
          {#if mode !== 'signin'}<input type="hidden" name="locale" value={$locale ?? ''} />{/if}
          <input
            type="email"
            name="email"
            placeholder={$_('login.form.emailPlaceholder')}
            autocomplete="email"
            value={form?.email ?? ''}
            disabled={loading}
            required
          />
          {#if mode !== 'forgot'}
            <div class="pwfield">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                placeholder={$_('login.form.passwordPlaceholder')}
                autocomplete={mode === 'signup' ? 'new-password' : 'current-password'}
                minlength={mode === 'signup' ? 6 : undefined}
                disabled={loading}
                required
              />
              <button type="button" class="reveal" onclick={() => (showPassword = !showPassword)} tabindex="-1">
                {showPassword ? $_('login.form.hide') : $_('login.form.show')}
              </button>
            </div>
          {/if}
          {#if mode !== 'signin' && data.turnstileSiteKey}
            <TurnstileWidget siteKey={data.turnstileSiteKey} resetSignal={challengeResets} />
          {/if}
          {#if mode === 'signin'}
            <div class="row">
              <button type="button" class="textlink" onclick={() => setMode('forgot')}>{$_('login.signin.forgot')}</button>
            </div>
          {/if}
          <button type="submit" class="cta" disabled={loading}>
            {#if loading}<span class="spinner" aria-hidden="true"></span>{$_('login.form.sending')}{:else}{mode === 'forgot' ? $_('login.form.sendReset') : mode === 'signup' ? $_('login.form.create') : $_('login.form.signin')}{/if}
          </button>
        </form>

        {#if form?.errorCode}<p class="err">{$_('login.error.' + form.errorCode)}</p>{:else if form?.error}<p class="err">{form.error}</p>{/if}
        {#if form?.errorCode === 'emailNotConfirmed'}
          <form method="POST" action="?/resend" class="form" use:enhance>
            <input type="hidden" name="email" value={form.email ?? ''} />
            <input type="hidden" name="locale" value={$locale ?? ''} />
            <button type="submit" class="cta" data-testid="resend-confirm">{$_('login.confirm.resend')}</button>
          </form>
        {/if}

        <p class="toggle">
          {#if mode === 'signin'}
            {$_('login.signin.noAccount')}
            <button type="button" class="textlink" onclick={() => setMode('signup')}>{$_('login.signin.createLink')}</button>
          {:else if mode === 'signup'}
            {$_('login.signup.haveAccount')}
            <button type="button" class="textlink" onclick={() => setMode('signin')}>{$_('login.signup.signinLink')}</button>
          {:else}
            <button type="button" class="textlink" onclick={() => setMode(data.preferSignup ? 'signup' : 'signin')}>{$_('login.forgot.back')}</button>
          {/if}
        </p>

        {#if mode !== 'forgot'}
          <p class="legal-notice">
            {@html $_('login.legal.notice', {
              values: {
                terms: legalLink(legalHref('terms'), $_('legal.terms')),
                privacy: legalLink(legalHref('privacy'), $_('legal.privacy')),
                cookies: legalLink(legalHref('cookies'), $_('legal.cookies'))
              }
            })}
          </p>
        {/if}
      {/if}
      </div>
    </div>
</main>

{#if showOpenInBrowser && inApp}
  <div class="iab-overlay" role="dialog" aria-modal="true">
    <div class="iab-card">
      <h2>{$_('login.inapp.title')}</h2>
      <p>
        {inApp.app
          ? $_('login.inapp.subApp', { values: { app: inApp.app } })
          : $_('login.inapp.sub')}
      </p>

      {#if guide}
        <p class="iab-steps-title">{guide.title}</p>
        <ol class="iab-steps">
          {#each guide.steps as step}
            <li>{step}</li>
          {/each}
        </ol>
      {/if}

      {#if inApp.os === 'android'}
        <a class="iab-primary" href={androidIntentUrl($page.url.href)}>{$_('login.inapp.openButton')}</a>
      {/if}

      <div class="iab-link">{$page.url.href}</div>
      <button type="button" class="iab-copy" onclick={copyLink}>
        {copied ? $_('login.inapp.copied') : $_('login.inapp.copy')}
      </button>
      <button type="button" class="iab-dismiss" onclick={() => (showOpenInBrowser = false)}>
        {$_('login.inapp.dismiss')}
      </button>
    </div>
  </div>
{/if}

<style>


  .page {
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--ui-space-8) var(--ui-space-4);
    box-sizing: border-box;
    background: var(--ui-app);
  }
  .form-inner {
    width: 100%;
    max-width: 400px;
    text-align: center;
  }
  .card {
    --field: var(--ui-wash);
    --field-hover: var(--ui-divider);
    padding: var(--ui-space-8);
    background: var(--ui-panel);
    border-radius: var(--ui-radius-lg);
    box-shadow: var(--ui-shadow-raised);
  }
  .lockup {
    display: flex;
    line-height: 1;
    width: fit-content;
    align-items: center;
    gap: var(--ui-space-2);
    margin: 0 auto var(--ui-space-6);
    text-decoration: none;
    --wordmark-size: 22px;
  }
  .sub {
    color: var(--ui-text-secondary);
    margin: var(--ui-space-2) auto 0;
    max-width: 40ch;
    line-height: 1.5;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    margin-top: var(--ui-space-6);
    width: 100%;
  }
  .oauth-form {
    margin-top: var(--ui-space-6);
  }
  .card > :global(.screen-reader) + :global(.oauth-form) {
    margin-top: 0;
  }
  .oauth-form + .oauth-form {
    margin-top: 8px;
  }
  .email-form {
    margin-top: 0;
  }
  .sub + .email-form {
    margin-top: var(--ui-space-6);
  }
  input {
    width: 100%;
    box-sizing: border-box;
    font-size: 16px;
    height: 40px;
    padding: 0 12px;
    border: 0;
    outline: none;
    background: var(--field);
    color: var(--ui-text);
    border-radius: var(--ui-radius-md);
    transition: background var(--ui-dur-fast) var(--ui-ease), box-shadow var(--ui-dur-fast) var(--ui-ease);
  }
  input:hover:not(:disabled) {
    background: var(--field-hover);
  }
  input:focus {
    box-shadow: var(--ui-ring);
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border: none;
    height: 40px;
    padding: 0 22px;
    border-radius: var(--ui-radius-md);
    font-size: var(--ui-text-lg);
    font-weight: var(--ui-weight-medium);
    cursor: pointer;
    white-space: nowrap;
    transition: background var(--ui-dur-fast) var(--ui-ease), filter var(--ui-dur-fast) var(--ui-ease);
  }
  button:focus-visible {
    outline: none;
    box-shadow: var(--ui-ring);
  }
  .cta {
    background: var(--ui-accent-solid);
    color: var(--ui-on-accent);
  }
  .cta:hover:not(:disabled) {
    filter: brightness(1.1);
  }
  button:disabled {
    cursor: default;
    opacity: 0.7;
  }
  .oauth {
    background: var(--field);
    color: var(--ui-text);
    border: 0;
  }
  .oauth:hover:not(:disabled) {
    background: var(--field-hover);
  }
  .oauth.apple {
    background: #000;
    color: #fff;
  }
  .oauth.apple:hover:not(:disabled) {
    background: #000;
    filter: brightness(1.25);
  }
  :global(:root[data-theme='dark']) .oauth.apple {
    background: #fff;
    color: #000;
  }
  .apple-id-token {
    display: none;
  }
  .oauth .gh {
    flex: 0 0 auto;
  }
  .divider {
    display: flex;
    align-items: center;
    gap: 14px;
    margin: var(--ui-space-4) 0;
    color: var(--ui-text-tertiary);
    font-size: 13px;
  }
  .divider::before,
  .divider::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--ui-divider);
  }
  input:disabled {
    opacity: 0.6;
  }
  .spinner {
    width: 15px;
    height: 15px;
    border: 2px solid rgba(255, 255, 255, 0.35);
    border-top-color: #fff;
    animation: spin 0.7s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .err {
    color: var(--ui-danger);
    background: color-mix(in srgb, var(--ui-danger) 10%, transparent);
    border-radius: var(--ui-radius-md);
    padding: var(--ui-space-2) var(--ui-space-3);
    font-size: 14px;
    line-height: 1.4;
    margin: var(--ui-space-3) 0 0;
  }
  .err:first-child {
    margin: 0 0 var(--ui-space-4);
  }

  .pwfield {
    position: relative;
  }
  .reveal {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    width: auto;
    background: transparent;
    border: none;
    color: var(--ui-text-secondary, #6e6e73);
    font-size: 13px;
    font-weight: 600;
    padding: 6px 8px;
    cursor: pointer;
  }
  .row {
    display: flex;
    justify-content: flex-end;
    margin-top: -4px;
  }
  .textlink {
    width: auto;
    height: auto;
    background: transparent;
    border: none;
    padding: 0;
    color: var(--ui-accent-text);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    text-decoration: none;
  }
  .textlink:hover {
    text-decoration: underline;
  }
  .toggle {
    margin: var(--ui-space-4) 0 0;
    font-size: 14px;
    color: var(--ui-text-secondary, #6e6e73);
  }

  .legal-notice {
    margin: var(--ui-space-3) 0 0;
    font-size: 12px;
    line-height: 1.5;
    color: var(--ui-text-tertiary, #9a9a9e);
  }
  .legal-notice :global(a) {
    color: inherit;
    text-decoration: underline;
  }

  .cli-notice {
    display: flex;
    align-items: center;
    gap: 10px;
    background: rgba(124, 92, 255, 0.08);
    border: 1px solid rgba(124, 92, 255, 0.25);
    padding: 12px 16px;
    margin-bottom: 24px;
    font-size: 14px;
    color: var(--ui-accent-text);
    font-weight: 500;
    border-radius: var(--ui-radius-md);
  }
  .cli-icon {
    font-size: 16px;
    flex: 0 0 auto;
  }

  @media (max-width: 480px) {
    .card {
      padding: var(--ui-space-6) var(--ui-space-4);
    }

    input,
    button {
      height: 44px;
    }
  }

  .iab-overlay {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    background: rgba(0, 0, 0, 0.5);
    padding: 16px;
  }
  .iab-card {
    width: 100%;
    max-width: 440px;
    background: var(--ui-panel, #fff);
    color: var(--ui-text, #1d1d1f);
    padding: 24px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
    border-radius: var(--ui-radius-lg);
    max-height: 100%;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .iab-card h2 {
    font-size: 1.3rem;
    font-weight: var(--heading-weight, 600);
    margin: 0 0 8px;
  }
  .iab-card p {
    color: var(--ui-text-secondary, #6e6e73);
    line-height: 1.5;
    margin: 0 0 16px;
  }
  .iab-steps-title {
    font-weight: 600;
    color: var(--ui-text, #1d1d1f);
    margin: 0 0 6px;
  }
  .iab-steps {
    margin: 0 0 16px;
    padding-left: 20px;
    line-height: 1.6;
    font-size: 15px;
  }
  .iab-steps li::marker {
    font-weight: 600;
  }
  .iab-primary {
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--ui-text, #1d1d1f);
    color: #fff;
    padding: 14px 22px;
    font-size: 15px;
    font-weight: 600;
    text-decoration: none;
    margin-bottom: 12px;
    border-radius: var(--ui-radius-sm);
  }
  .iab-link {
    font-size: 13px;
    color: var(--ui-text-secondary, #6e6e73);
    background: var(--surface, #f5f5f7);
    border: 1px solid var(--ui-divider-strong, #d2d2d7);
    padding: 10px 12px;
    margin-bottom: 12px;
    word-break: break-all;
    border-radius: var(--ui-radius-md);
  }
  .iab-copy {
    width: 100%;
    background: var(--ui-text, #1d1d1f);
    color: #fff;
    border: none;
    padding: 13px 22px;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
  }
  .iab-dismiss {
    width: 100%;
    background: transparent;
    color: var(--ui-text-secondary, #6e6e73);
    border: none;
    padding: 12px;
    margin-top: 4px;
    font-size: 14px;
    cursor: pointer;
  }
</style>
