import { describe, test, expect, mock, beforeEach } from 'bun:test';

const oauth = mock(async () => ({}));
const getUser = mock(async () => ({ data: { user: { id: 'shared-cloud-id', user_metadata: {} } }, error: null }));
const updateUser = mock(async () => ({ error: null }));
const markSignedInState = mock(() => {});
mock.module('../integrations/lovable/index.ts', () => ({ lovable: { auth: { signInWithOAuth: oauth } } }));
mock.module('../integrations/supabase/client.ts', () => ({ supabase: { auth: { getUser, updateUser } } }));
mock.module('../lib/auth-flow.ts', () => ({ markSignedInState }));
globalThis.window = { location: { origin: 'http://localhost:8080' } };
const { signInWithGoogle } = await import('../lib/google-auth.ts');

beforeEach(() => {
  for (const fn of [oauth, getUser, updateUser, markSignedInState]) fn.mockClear();
  oauth.mockImplementation(async () => ({}));
  getUser.mockImplementation(async () => ({ data: { user: { id: 'shared-cloud-id', user_metadata: {} } }, error: null }));
});

describe('Google uses the shared account session', () => {
  test('returns the verified Cloud identity used by email and private data', async () => {
    const result = await signInWithGoogle();
    expect(result.user?.id).toBe('shared-cloud-id');
    expect(oauth).toHaveBeenCalledWith('google', { redirect_uri: 'http://localhost:8080', extraParams: { prompt: 'select_account' } });
    expect(markSignedInState).toHaveBeenCalledTimes(1);
  });
  test('does not unlock private data before a redirect establishes a session', async () => {
    oauth.mockImplementation(async () => ({ redirected: true }));
    expect((await signInWithGoogle()).user).toBeNull();
    expect(getUser).not.toHaveBeenCalled();
    expect(markSignedInState).not.toHaveBeenCalled();
  });
  test('does not treat a Google result without a verified Cloud session as signed in', async () => {
    getUser.mockImplementation(async () => ({ data: { user: null }, error: new Error('invalid') }));
    const result = await signInWithGoogle();
    expect(result.user).toBeNull();
    expect(result.error).toBeTruthy();
    expect(markSignedInState).not.toHaveBeenCalled();
  });
  test('does not unlock private data after a provider error', async () => {
    oauth.mockImplementation(async () => ({ error: new Error('provider failure') }));
    expect((await signInWithGoogle()).error).toBeTruthy();
    expect(getUser).not.toHaveBeenCalled();
    expect(markSignedInState).not.toHaveBeenCalled();
  });
});
