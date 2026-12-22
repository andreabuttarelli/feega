import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

const onboardingPathFor = vi.fn();
const sendsToStudio = vi.fn();
vi.mock('$lib/server/org-access', () => ({ sendsToStudio: (...args: unknown[]) => sendsToStudio(...args) }));
vi.mock('$lib/server/onboarding/onboarding', async (orig) => ({
  ...(await orig<object>()),
  onboardingPathFor: (...args: unknown[]) => onboardingPathFor(...args)
}));

const { load } = await import('./+layout.server');

function profileWith(status: string | null) {
  return { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { onboarding_status: status } }) }) }) }) };
}

function run(path: string, user: object | null, status: string | null = 'completed') {
  const url = new URL(`https://oh.feega.app${path}`);
  return (load as any)({
    url,
    untrack: <T>(read: () => T) => read(),
    cookies: { get: () => undefined },
    locals: { safeGetSession: async () => ({ session: user ? {} : null, user }), db: async () => profileWith(status) }
  });
}

async function target(path: string, user: object | null, status: string | null = 'completed') {
  try {
    await run(path, user, status);
  } catch (error) {
    if (isRedirect(error)) {
      return error.location;
    }
    throw error;
  }
  return null;
}

beforeEach(() => {
  onboardingPathFor.mockReset();
  sendsToStudio.mockReset().mockResolvedValue(false);
});

describe('app layout onboarding gate', () => {
  it('sends a user who still needs onboarding there, keeping the path', async () => {
    onboardingPathFor.mockResolvedValueOnce('/onboarding?next=%2Fapp%2Fsettings%2Fprofile');

    await expect(target('/app/settings/profile', { id: 'u1' })).resolves.toBe('/onboarding?next=%2Fapp%2Fsettings%2Fprofile');
    expect(onboardingPathFor).toHaveBeenCalledWith(expect.anything(), expect.anything(), null, '/app/settings/profile');
  });

  it('lets a finished account through', async () => {
    onboardingPathFor.mockResolvedValueOnce(null);

    await expect(target('/app', { id: 'u1' })).resolves.toBeNull();
  });

  it('leaves a signed-out visitor to the existing behaviour', async () => {
    await expect(target('/app', null)).resolves.toBeNull();
    expect(onboardingPathFor).not.toHaveBeenCalled();
  });

  it('sends a user who has not seen the tour to it', async () => {
    onboardingPathFor.mockResolvedValueOnce(null);

    await expect(target('/app', { id: 'u1' }, null)).resolves.toBe('/welcome');
  });

  it.each(['completed', 'dismissed'])('lets a user who %s the tour through', async (status) => {
    onboardingPathFor.mockResolvedValueOnce(null);

    await expect(target('/app/settings/profile', { id: 'u1' }, status)).resolves.toBeNull();
  });

  it('asks for the name before the tour', async () => {
    onboardingPathFor.mockResolvedValueOnce('/onboarding?next=%2Fapp');

    await expect(target('/app', { id: 'u1' }, null)).resolves.toBe('/onboarding?next=%2Fapp');
  });
});

describe('app layout old-account notice', () => {
  const oldUser = { id: 'u1', confirmation_sent_at: null, app_metadata: {}, identities: [{ provider: 'email' }] };

  it('tells an account never proven by its owner to confirm the email', async () => {
    onboardingPathFor.mockResolvedValue(null);

    await expect(run('/app', oldUser)).resolves.toEqual({ emailUnproven: true });
  });

  it('stays quiet for a proven account', async () => {
    onboardingPathFor.mockResolvedValue(null);

    await expect(run('/app', { ...oldUser, app_metadata: { email_proven_at: 1 } })).resolves.toEqual({ emailUnproven: false });
  });
});

describe('app layout Studio gate', () => {
  it('sends a content editor to Studio from the dashboard, a project and the links page', async () => {
    onboardingPathFor.mockResolvedValue(null);
    sendsToStudio.mockResolvedValue(true);

    for (const path of ['/app', '/app/p/acme--shop', '/app/links', '/app/studios', '/app/hosts']) {
      await expect(target(path, { id: 'u1' })).resolves.toBe('/studio');
    }
  });
});

describe('app layout rerun cost', () => {
  it('does not read the url tracked after the first check, so a client navigation does not rerun the gate', async () => {
    onboardingPathFor.mockResolvedValue(null);
    let tracking = true;
    const trackedReads: string[] = [];
    const url = new URL('https://oh.feega.app/app/settings/profile');
    const watched = new Proxy(url, {
      get: (target, key) => {
        if (tracking && typeof key === 'string') {
          trackedReads.push(key);
        }
        const value = Reflect.get(target, key);
        return typeof value === 'function' ? value.bind(target) : value;
      }
    });

    await (load as any)({
      url: watched,
      untrack: <T>(read: () => T) => {
        tracking = false;
        try {
          return read();
        } finally {
          tracking = true;
        }
      },
      cookies: { get: () => undefined },
      locals: { safeGetSession: async () => ({ session: {}, user: { id: 'u1' } }), db: async () => profileWith('completed') }
    });

    expect(trackedReads).toEqual([]);
  });

  it('starts the Studio and tour checks while onboarding is still being read', async () => {
    let finishOnboarding: (path: string | null) => void = () => {};
    onboardingPathFor.mockReturnValueOnce(new Promise((resolve) => (finishOnboarding = resolve)));

    const pending = target('/app', { id: 'u1' });
    await vi.waitFor(() => expect(sendsToStudio).toHaveBeenCalled());
    finishOnboarding(null);

    await expect(pending).resolves.toBeNull();
  });

  it('still sends to onboarding first when Studio would also apply', async () => {
    onboardingPathFor.mockResolvedValueOnce('/onboarding?next=%2Fapp');
    sendsToStudio.mockResolvedValue(true);

    await expect(target('/app', { id: 'u1' }, null)).resolves.toBe('/onboarding?next=%2Fapp');
  });
});
