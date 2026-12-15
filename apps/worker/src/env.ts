import type { TokenStore } from './token-store.js';
import type { Credentials } from './whoop.js';

export interface Env extends Credentials {
  TOKEN_ENC_KEY: string;
  SETUP_CODE: string;
  ADMIN_TOKEN: string;
  OAUTH_KV: KVNamespace;
  TOKEN_STORE: DurableObjectNamespace<TokenStore>;
}

export function owner(env: Env) {
  return env.TOKEN_STORE.getByName('owner');
}
