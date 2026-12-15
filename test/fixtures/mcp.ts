// SYNTHETIC — local protocol fixtures, no live authentication or WHOOP requests.
import data from './whoop/resources.json' with { type: 'json' };
export const client_id = 'https://chatgpt.com/oauth/client.json';
export const redirect_uri =
  'https://chatgpt.com/connector_platform_oauth_redirect';
export const document = {
  client_id,
  client_name: 'ChatGPT',
  redirect_uris: [redirect_uri],
  token_endpoint_auth_method: 'none',
};
export const verifier = 'synthetic-'.repeat(5);
export const range = { start_date: '2025-01-01', end_date: '2025-01-03' };
export const nap = {
  ...data.sleep,
  id: 'synthetic-nap',
  nap: true,
  score: null,
};
export const badBody = 'synthetic private upstream error';
export const paths: Record<string, unknown[]> = {
  '/cycle': data.cycles,
  '/recovery': [data.recovery],
  '/activity/sleep': [nap, data.sleep],
  '/activity/workout': [data.workout],
};
