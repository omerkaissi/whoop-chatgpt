// SYNTHETIC — local Workers runtime only.
export const bindings = {
  WHOOP_CLIENT_ID: 'synthetic-client',
  WHOOP_CLIENT_SECRET: 'synthetic-secret',
  TOKEN_ENC_KEY: btoa('s'.repeat(32)),
  SETUP_CODE: 'synthetic-setup',
  ADMIN_TOKEN: 'synthetic-admin',
};

export const scope =
  'offline read:profile read:body_measurement read:cycles read:recovery read:sleep read:workout';
export const callback =
  'https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev/whoop/callback';
export const code = 'synthetic-authorization';
export const profile = { user_id: 1 };
export const otherProfile = { user_id: 2 };

export function grant(revision: number, expires_in = 3600) {
  return {
    access_token: 'synthetic-access-' + revision,
    refresh_token: 'synthetic-refresh-' + revision,
    scope,
    expires_in,
  };
}
