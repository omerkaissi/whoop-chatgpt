const origin = 'https://api.prod.whoop.com';
export const issuer =
  'https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev';
export const mcpCallback = issuer + '/oauth/whoop-callback';
const setupCallback = issuer + '/whoop/callback';
const scopes = [
  'offline',
  'read:profile',
  'read:body_measurement',
  'read:cycles',
  'read:recovery',
  'read:sleep',
  'read:workout',
];

export interface Credentials {
  WHOOP_CLIENT_ID: string;
  WHOOP_CLIENT_SECRET: string;
}

export function authorize(
  clientId: string,
  state: string,
  redirectUri = setupCallback,
) {
  const url = new URL('/oauth/oauth2/auth', origin);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: scopes.join(' '),
    state,
  }).toString();
  return url.href;
}

export interface Grant {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  scope: string;
}

// Workers supports manual redirects on our compatibility date. Reject all
// non-2xx responses so credentials never follow a redirect to another host.
export class WhoopResponseError extends Error {
  constructor(
    readonly stage: 'token' | 'profile',
    readonly status: number,
  ) {
    super('WHOOP request failed');
  }
}

async function exchange(
  env: Credentials,
  params: Record<string, string>,
  defaultScope: string,
): Promise<Grant> {
  const started = Date.now();
  const response = await fetch(origin + '/oauth/oauth2/token', {
    method: 'POST',
    redirect: 'manual',
    body: new URLSearchParams({
      client_id: env.WHOOP_CLIENT_ID,
      client_secret: env.WHOOP_CLIENT_SECRET,
      ...params,
    }),
  });
  if (!response.ok) throw new WhoopResponseError('token', response.status);
  const {
    access_token,
    refresh_token,
    expires_in,
    scope = defaultScope,
  } = await response.json<Record<string, unknown>>();
  if (
    typeof access_token !== 'string' ||
    !access_token ||
    typeof refresh_token !== 'string' ||
    !refresh_token ||
    typeof expires_in !== 'number' ||
    !Number.isSafeInteger(expires_in) ||
    expires_in <= 0 ||
    typeof scope !== 'string' ||
    !scope.split(/\s+/).every((s) => scopes.includes(s))
  ) {
    throw new WhoopResponseError('token', response.status);
  }
  return {
    access_token,
    refresh_token,
    expires_at: started + expires_in * 1000,
    scope,
  };
}

export async function linkGrant(
  env: Credentials,
  code: string,
  redirectUri = setupCallback,
) {
  const grant = await exchange(
    env,
    { grant_type: 'authorization_code', code, redirect_uri: redirectUri },
    scopes.join(' '),
  );
  const profile = await fetch(origin + '/developer/v2/user/profile/basic', {
    headers: { Authorization: 'Bearer ' + grant.access_token },
    redirect: 'manual',
  });
  if (!profile.ok) throw new WhoopResponseError('profile', profile.status);
  const { user_id } = await profile.json<{ user_id: unknown }>();
  if (typeof user_id !== 'number' || !Number.isSafeInteger(user_id))
    throw new WhoopResponseError('profile', profile.status);
  return { owner_whoop_user_id: user_id, grant };
}

export function refreshGrant(
  env: Credentials,
  refreshToken: string,
  scope: string,
) {
  return exchange(
    env,
    {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      scope: 'offline',
    },
    scope,
  );
}
