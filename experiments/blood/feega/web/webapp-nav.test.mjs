import test from 'node:test'
import assert from 'node:assert/strict'
import {
  authRedirectOf,
  autoProviderOf,
  billingOutcomeOf,
  cliCallbackRedirect,
  cliDeviceRedirect,
  dashboardGateFor,
  inviteErrorOf,
  inviteLandingTarget,
  inviteTokenOf,
  loginPathFor,
  loginRedirectTarget,
  adminGate,
  onboardingStepTarget,
  parsePairLink,
  projectEditorRedirect,
  roleCan,
  welcomeRedirect,
  projectLocationOf,
  redirectOf,
  returnPathOf,
  rootTarget,
  isLocalCanvas,
  isEditorHost,
  routeRedirect,
  signOutDestination
} from './webapp-nav.js'

test('root goes to the dashboard when signed in and to login when signed out', () => {
  assert.equal(rootTarget('', true), '/app')
  assert.equal(rootTarget('', false), '/login')
  assert.equal(rootTarget('?x=1', true), '/app')
})

test('root with an auth code or error goes to the auth callback with the query', () => {
  assert.equal(rootTarget('?code=abc', false), '/auth/callback?code=abc')
  assert.equal(rootTarget('?error_description=nope', true), '/auth/callback?error_description=nope')
})

test('next keeps same-origin paths with query and hash', () => {
  assert.equal(returnPathOf('/app/cloud/open?repo=a/b'), '/app/cloud/open?repo=a/b')
  assert.equal(returnPathOf('/app/settings/profile#x'), '/app/settings/profile#x')
  assert.equal(returnPathOf('/app/settings/billing?checkout=canceled'), '/app/settings/billing?checkout=canceled')
})

test('next refuses off-site, scheme-relative, control and backslash paths', () => {
  for (const raw of [null, '', 'onboarding', 'https://evil.example/x', '//evil.example', '/\\evil.example', '\\\\evil.example', 'javascript:alert(1)', '/\tevil', ' /app']) {
    assert.equal(returnPathOf(raw), null)
  }
})

test('loginPathFor encodes the return path', () => {
  assert.equal(loginPathFor('/app/cloud/open?repo=a/b'), '/login?next=%2Fapp%2Fcloud%2Fopen%3Frepo%3Da%2Fb')
})

test('signOutDestination keeps a safe next and drops an unsafe one', () => {
  assert.equal(signOutDestination('/app/settings/profile'), '/login?next=%2Fapp%2Fsettings%2Fprofile')
  assert.equal(signOutDestination(null), '/login')
  assert.equal(signOutDestination('https://evil.example/x'), '/login')
  assert.equal(signOutDestination('//evil.example'), '/login')
})

test('protected dashboard and studio paths send signed-out visitors to login with next', () => {
  assert.equal(dashboardGateFor('/app'), '/login?next=%2Fapp')
  assert.equal(dashboardGateFor('/app/cloud/open?repo=a/b'), '/login?next=%2Fapp%2Fcloud%2Fopen%3Frepo%3Da%2Fb')
  assert.equal(dashboardGateFor('/studio/northwind'), '/login?next=%2Fstudio%2Fnorthwind')
  assert.equal(dashboardGateFor('/apples'), null)
  assert.equal(dashboardGateFor('/studios'), null)
  assert.equal(dashboardGateFor('/login'), null)
})

test('redirectOf sends a signed-out app request through the login gate', () => {
  assert.equal(redirectOf({ path: '/app/settings/billing', search: '?checkout=success&session_id=cs_1', signedIn: false }), '/login?next=%2Fapp%2Fsettings%2Fbilling%3Fcheckout%3Dsuccess%26session_id%3Dcs_1')
  assert.equal(redirectOf({ path: '/studio/northwind', search: '', signedIn: false }), '/login?next=%2Fstudio%2Fnorthwind')
  assert.equal(redirectOf({ path: '/oauth/authorize', search: '?client_id=c', signedIn: false }), '/login?next=%2Foauth%2Fauthorize%3Fclient_id%3Dc')
})

test('a signed-in login returns to next or the dashboard', () => {
  assert.equal(redirectOf({ path: '/login', search: '?next=%2Fapp%2Fsettings%2Fbilling%3Fcheckout%3Dcanceled', signedIn: true }), '/app/settings/billing?checkout=canceled')
  assert.equal(redirectOf({ path: '/login', search: '?next=https%3A%2F%2Fevil.example', signedIn: true }), '/app')
  assert.equal(redirectOf({ path: '/login', search: '', signedIn: true }), '/app')
  assert.equal(redirectOf({ path: '/login', search: '?invite_error=invalid', signedIn: true }), null)
})

test('settings, legacy and machine routes redirect to their canonical address', () => {
  assert.equal(routeRedirect('/app/settings'), '/app/settings/profile')
  assert.equal(routeRedirect('/app/settings/'), '/app/settings/profile')
  assert.equal(routeRedirect('/app/machines'), '/app/hosts')
  assert.equal(routeRedirect('/app/sites'), '/app/studios')
  assert.equal(routeRedirect('/app/cloud'), '/app')
  assert.equal(routeRedirect('/app/unknown'), null)
  assert.equal(redirectOf({ path: '/app/settings', search: '', signedIn: true }), '/app/settings/profile')
  assert.equal(redirectOf({ path: '/app/unknown', search: '', signedIn: true }), '/app')
  assert.equal(redirectOf({ path: '/app/team', search: '', signedIn: true }), null)
})

test('open and legacy cloud open land on the project with the kept query', () => {
  assert.equal(projectLocationOf('?repo=owner/proj&ref=main&room=r1&path=%2Fdocs&drop=1'), '/app/p/owner--proj?ref=main&room=r1&path=%2Fdocs')
  assert.equal(projectLocationOf('?repo=bad'), '/app/p/new')
  assert.equal(redirectOf({ path: '/open', search: '?repo=owner/proj&ref=main', signedIn: false }), '/app/p/owner--proj?ref=main')
  assert.equal(redirectOf({ path: '/app/cloud/open', search: '?repo=owner/proj&ref=main', signedIn: true }), '/app/p/owner--proj?ref=main')
  assert.equal(redirectOf({ path: '/app/cloud/open', search: '?repo=owner/proj&ref=main', signedIn: false }), '/login?next=%2Fapp%2Fcloud%2Fopen%3Frepo%3Downer%2Fproj%26ref%3Dmain')
})

test('CLI callback without port and state goes home', () => {
  assert.equal(cliCallbackRedirect({ port: '', state: '', signedIn: true }), '/')
  assert.equal(cliCallbackRedirect({ port: '', state: '', signedIn: false }), '/')
  assert.equal(cliCallbackRedirect({ port: '4000', state: 's1', signedIn: true }), null)
})

test('CLI callback signed out goes to login carrying port, state and provider', () => {
  const target = redirectOf({ path: '/cli/callback', search: '?cli_port=4000&cli_state=s1&provider=google', signedIn: false, provider: 'google' })
  assert.equal(target, '/login?cli_port=4000&cli_state=s1&provider=google')
  assert.equal(redirectOf({ path: '/cli/callback', search: '?cli_port=4000&cli_state=s1', signedIn: false }), '/login?cli_port=4000&cli_state=s1')
})

test('CLI device signed out goes to login with the code in next', () => {
  assert.equal(cliDeviceRedirect({ code: 'BCDF-GHJK', signedIn: false }), `/login?next=${encodeURIComponent('/cli/device?code=BCDF-GHJK')}`)
  assert.equal(redirectOf({ path: '/cli/device', search: '?code=BCDF-GHJK', signedIn: false }), `/login?next=${encodeURIComponent('/cli/device?code=BCDF-GHJK')}`)
  assert.equal(cliDeviceRedirect({ code: 'BCDF-GHJK', signedIn: true }), null)
})

test('onboarding and welcome signed out go to plain login', () => {
  assert.equal(redirectOf({ path: '/onboarding', search: '?next=%2Fapp', signedIn: false }), '/login')
  assert.equal(redirectOf({ path: '/onboarding/profile', search: '', signedIn: false }), '/login')
  assert.equal(redirectOf({ path: '/welcome', search: '?replay=1', signedIn: false }), '/login')
  assert.equal(redirectOf({ path: '/onboarding', search: '', signedIn: true }), null)
})

test('reset password signed out goes back to login with the link error', () => {
  assert.equal(redirectOf({ path: '/auth/reset-password', search: '?invite_token=t', signedIn: false }), '/login?error=link')
  assert.equal(redirectOf({ path: '/auth/reset-password', search: '', signedIn: true }), null)
})

test('auth callback errors and missing codes redirect to login', () => {
  assert.equal(authRedirectOf({ path: '/auth/callback', search: '?error=access_denied&error_description=cancelled' }), '/login?error=oauth')
  assert.equal(authRedirectOf({ path: '/auth/callback', search: '?error=server_error&error_description=Please%20use%20a%20work%20or%20personal%20email%20address.' }), '/login?error=blockedDomain')
  assert.equal(authRedirectOf({ path: '/auth/callback', search: '' }), '/login')
  assert.equal(authRedirectOf({ path: '/auth/callback', search: '?code=ok**' }), null)
})

test('auth confirm without a token redirects to login with the link error', () => {
  assert.equal(authRedirectOf({ path: '/auth/confirm', search: '' }), '/login?error=link')
  assert.equal(authRedirectOf({ path: '/auth/confirm', search: '?token_hash=h&type=signup&next=%2Fapp' }), null)
})

test('billing outcome reads checkout success, cancel and ignores success without session', () => {
  assert.deepEqual(billingOutcomeOf('checkout=success&session_id=cs_1'), { outcome: 'paid', sessionId: 'cs_1' })
  assert.deepEqual(billingOutcomeOf('?checkout=success'), { outcome: '', sessionId: '' })
  assert.deepEqual(billingOutcomeOf(new URLSearchParams('checkout=canceled')), { outcome: 'canceled', sessionId: '' })
  assert.deepEqual(billingOutcomeOf(new URLSearchParams('session_id=cs_1')), { outcome: '', sessionId: '' })
})

test('auto OAuth only accepts google and github', () => {
  assert.equal(autoProviderOf('?provider=google'), 'google')
  assert.equal(autoProviderOf('?provider=github'), 'github')
  assert.equal(autoProviderOf('?provider=apple'), '')
  assert.equal(autoProviderOf('?provider=evil'), '')
})

test('invite token and invite error are read from the query', () => {
  assert.equal(inviteTokenOf('?invite_token=tok-1'), 'tok-1')
  assert.equal(inviteErrorOf(new URLSearchParams('invite_error=expired')), 'expired')
  assert.equal(loginRedirectTarget({ signedIn: false, next: '/app', inviteError: '' }), null)
})

test('invite acceptance lands on the team with the join result or back on login with the error', () => {
  assert.equal(inviteLandingTarget({ accepted: true, already: false, outcome: '' }), '/app/team?joined=new')
  assert.equal(inviteLandingTarget({ accepted: true, already: true, outcome: '' }), '/app/team?joined=already')
  assert.equal(inviteLandingTarget({ accepted: false, already: false, outcome: 'expired' }), '/login?invite_error=expired')
  assert.equal(inviteLandingTarget({ accepted: false, already: false, outcome: 'other' }), '/login?invite_error=invalid')
})

test('a relay or sandbox host serves the editor canvas at the root, account hosts keep their router', () => {
  assert.equal(isEditorHost('abcdefghij.relay.feega.link', '/', ''), true)
  assert.equal(isEditorHost('abc.relay.test', '/', '?token=t&next=%2F'), true)
  assert.equal(isEditorHost('oh.feega.app', '/', ''), false)
  assert.equal(isEditorHost('feega.app', '/', ''), false)
  assert.equal(isEditorHost('localhost', '/login', ''), false)
  assert.equal(isEditorHost('abcdefghij.relay.feega.link', '/login', ''), false)
  assert.equal(isEditorHost('abcdefghij.relay.feega.link', '/', '?code=abc'), false)
})

test('a local engine page keeps the canvas at the root', () => {
  assert.equal(isLocalCanvas('localhost', '/', ''), true)
  assert.equal(isLocalCanvas('127.0.0.1', '/', '?x=1'), true)
  assert.equal(isLocalCanvas('oh.feega.app', '/', ''), false)
  assert.equal(isLocalCanvas('localhost', '/login', ''), false)
  assert.equal(isLocalCanvas('localhost', '/', '?code=abc'), false)
})

test('Stripe portal return lands on billing and keeps the billing query rules', () => {
  assert.equal(redirectOf({ path: '/app/settings/billing', search: '', signedIn: true }), null)
  assert.equal(dashboardGateFor('/app/settings/billing'), '/login?next=%2Fapp%2Fsettings%2Fbilling')
  assert.equal(returnPathOf('/app/settings/billing?checkout=canceled'), '/app/settings/billing?checkout=canceled')
  assert.deepEqual(billingOutcomeOf(''), { outcome: '', sessionId: '' })
})

test('a project editor url with a malformed slug goes back to the dashboard', () => {
  assert.equal(projectEditorRedirect('/app/p/owner--proj'), null)
  assert.equal(projectEditorRedirect('/app/p/new'), null)
  assert.equal(projectEditorRedirect('/app/p/owner--proj/'), null)
  assert.equal(projectEditorRedirect('/app/p/no-separator'), '/app')
  assert.equal(projectEditorRedirect('/app/p/owner--proj/extra'), '/app')
  assert.equal(projectEditorRedirect('/app/p/'), '/app')
})

test('first-run tour seen sends the visitor to the dashboard, replay and unseen stay', () => {
  assert.equal(welcomeRedirect({ mode: 'first', seen: true }), '/app')
  assert.equal(welcomeRedirect({ mode: 'first', seen: false }), null)
  assert.equal(welcomeRedirect({ mode: 'replay', seen: true }), null)
})

test('onboarding step target asks for the missing name and org, then the profile, then next', () => {
  assert.equal(onboardingStepTarget({ needsName: true, needsOrg: false, profilePending: true, next: '/app/team' }), '/onboarding?next=%2Fapp%2Fteam')
  assert.equal(onboardingStepTarget({ needsName: false, needsOrg: true, profilePending: false, next: 'https://evil.example' }), '/onboarding?next=%2Fapp')
  assert.equal(onboardingStepTarget({ needsName: false, needsOrg: false, profilePending: true, next: '/app/team' }), '/onboarding/profile?next=%2Fapp%2Fteam')
  assert.equal(onboardingStepTarget({ needsName: false, needsOrg: false, profilePending: false, next: '/app/team' }), null)
})

test('admin gate sends signed-out visitors to login and hides the page from everyone else who is not a confirmed admin', () => {
  assert.equal(adminGate({ signedIn: false, confirmed: true, admin: true }), '/login')
  assert.equal(adminGate({ signedIn: true, confirmed: false, admin: true }), 'not_found')
  assert.equal(adminGate({ signedIn: true, confirmed: true, admin: false }), 'not_found')
  assert.equal(adminGate({ signedIn: true, confirmed: true, admin: true }), null)
})

test('team, studio and env permissions follow the org role table', () => {
  assert.equal(roleCan('owner', 'invite'), true)
  assert.equal(roleCan('admin', 'manageSecrets'), true)
  assert.equal(roleCan('developer', 'manageSecrets'), false)
  assert.equal(roleCan('developer', 'invite'), false)
  assert.equal(roleCan('developer', 'edit'), true)
  assert.equal(roleCan('content_editor', 'useStudio'), true)
  assert.equal(roleCan('content_editor', 'edit'), false)
  assert.equal(roleCan('viewer', 'view'), true)
  assert.equal(roleCan('viewer', 'useStudio'), false)
  assert.equal(roleCan('admin', 'manageSites'), true)
  assert.equal(roleCan('developer', 'manageSites'), false)
  assert.equal(roleCan('nobody', 'view'), false)
})

test('a phone link needs https or localhost, the pair path, no query and a valid hash', () => {
  const key = 'A'.repeat(22)
  const token = 't'.repeat(16)
  assert.deepEqual(parsePairLink(`https://oh.feega.app/pair#abcdefghij.${key}.${token}`), { hostId: 'abcdefghij', keyPrint: key, token, origin: 'https://oh.feega.app' })
  assert.equal(parsePairLink(`http://127.0.0.1:4790/pair#abcdefghij.${key}.${token}`)?.origin, 'http://127.0.0.1:4790')
  assert.equal(parsePairLink(`http://oh.feega.app/pair#abcdefghij.${key}.${token}`), null)
  assert.equal(parsePairLink(`https://oh.feega.app/pair?x=1#abcdefghij.${key}.${token}`), null)
  assert.equal(parsePairLink(`https://oh.feega.app/other#abcdefghij.${key}.${token}`), null)
  assert.equal(parsePairLink(`https://oh.feega.app/pair#notasid.${key}.${token}`), null)
  assert.equal(parsePairLink(`https://oh.feega.app/pair#abcdefghij.${key}.${token}.extra`), null)
  assert.equal(parsePairLink(`https://oh.feega.app/pair#abcdefghij.${key}.short`), null)
  assert.equal(parsePairLink('not a link'), null)
})

test('redirectOf sends a malformed project slug to the dashboard', () => {
  assert.equal(redirectOf({ path: '/app/p/no-separator', search: '', signedIn: true }), '/app')
  assert.equal(redirectOf({ path: '/app/p/owner--proj', search: '', signedIn: true }), null)
  assert.equal(redirectOf({ path: '/app/p/new', search: '?name=x', signedIn: true }), null)
})
