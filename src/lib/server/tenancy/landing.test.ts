import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$lib/server/db/client', () => ({ createServiceRoleDb: vi.fn() }));
vi.mock('$lib/server/core-usage', () => ({ markSignedUp: vi.fn(), orgIdentify: vi.fn() }));

const { landingPath } = await import('./landing');

const USER = { id: 'u9', email: 'ana@dazero.co' } as never;
const DB = {} as never;

const deps = {
  ensureProfile: vi.fn(async () => ({ termsAcceptedAt: '2026-01-01' })),
  recordTermsAcceptance: vi.fn(),
  acceptInvite: vi.fn(),
  homePathFor: vi.fn(async () => '/app'),
  track: vi.fn(),
  setActiveOrg: vi.fn(),
  sendWelcome: vi.fn(async () => undefined)
};

const cookies = { get: vi.fn(() => undefined), set: vi.fn(), delete: vi.fn() };

const land = (token: string | null) => landingPath(DB, USER, cookies as never, token, deps as never);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('landing after an invite link', () => {
  it('lands a new member on the team page with the joined flag, and makes that team the current one', async () => {
    deps.acceptInvite.mockResolvedValue({ outcome: 'accepted', orgId: 'o1', role: 'viewer', already: false });

    expect(await land('tok')).toBe('/app/team?joined=new');
    expect(deps.setActiveOrg).toHaveBeenCalledWith(DB, { userId: 'u9', orgId: 'o1' });
    expect(cookies.set).toHaveBeenCalledWith('dz-org', 'o1', expect.objectContaining({ path: '/', httpOnly: false }));
  });

  it('tells a member who clicks again that they were already in', async () => {
    deps.acceptInvite.mockResolvedValue({ outcome: 'accepted', orgId: 'o1', role: 'developer', already: true });

    expect(await land('tok')).toBe('/app/team?joined=already');
  });

  it.each(['invalid', 'expired', 'used', 'wrong_email'])('sends %s back to sign in with that reason', async (outcome) => {
    deps.acceptInvite.mockResolvedValue({ outcome });

    expect(await land('tok')).toBe(`/login?invite_error=${outcome}`);
    expect(deps.setActiveOrg).not.toHaveBeenCalled();
    expect(cookies.set).not.toHaveBeenCalled();
  });

  it('asks an invited new account nothing on the way', async () => {
    deps.ensureProfile.mockResolvedValueOnce({ termsAcceptedAt: null as never });
    deps.acceptInvite.mockResolvedValue({ outcome: 'accepted', orgId: 'o1', role: 'viewer', already: false });

    expect(await land('tok')).toBe('/app/team?joined=new');
    expect(deps.recordTermsAcceptance).toHaveBeenCalled();
  });
});

describe('landing after the first sign-in', () => {
  beforeEach(() => {
    deps.ensureProfile.mockResolvedValueOnce({ termsAcceptedAt: null as never });
  });

  it('goes straight to the download page and sends the welcome email once', async () => {
    expect(await land(null)).toBe('/app');
    expect(deps.sendWelcome).toHaveBeenCalledTimes(1);
    expect(deps.sendWelcome).toHaveBeenCalledWith(USER);
  });

  it('goes back to the shared link that asked for sign-in, not to the download page', async () => {
    cookies.get.mockImplementation(((name: string) => (name === 'feega_return' ? '/s/abc' : undefined)) as never);

    expect(await land(null)).toBe('/s/abc');
    cookies.get.mockImplementation(() => undefined);
  });

  it('still lands when the email fails', async () => {
    deps.sendWelcome.mockRejectedValueOnce(new Error('Resend 500'));

    expect(await land(null)).toBe('/app');
  });

  it('sends nothing to someone who signed in before', async () => {
    deps.ensureProfile.mockReset();
    deps.ensureProfile.mockResolvedValue({ termsAcceptedAt: '2026-01-01' });

    expect(await land(null)).toBe('/app');
    expect(deps.sendWelcome).not.toHaveBeenCalled();
  });
});
