import { WhoopClient } from './whoop/client.js';
import {
  diagnosticFailure,
  scanBatch,
  singletonDiagnostics,
  type Scan,
} from './whoop/diagnostics.js';
import { DurableObject } from 'cloudflare:workers';
import { importKey, open, randomState, seal, type Sealed } from './crypto.js';
import {
  WhoopResponseError,
  linkGrant,
  refreshGrant,
  type Credentials,
  type Grant,
} from './whoop.js';

interface StoredLink {
  owner_whoop_user_id: number;
  access_token: Sealed;
  refresh_token: Sealed;
  expires_at: number;
  scope: string;
  linked_at: string;
  last_refresh_at: string | null;
  last_refresh_status: 'ok' | 'failed' | null;
}

export class RefreshError extends Error {
  constructor() {
    super('WHOOP refresh failed');
    this.name = 'RefreshError';
  }
}

async function encrypted(key: CryptoKey, grant: Grant) {
  return {
    access_token: await seal(key, grant.access_token),
    refresh_token: await seal(key, grant.refresh_token),
    expires_at: grant.expires_at,
    scope: grant.scope,
  };
}

type StoreEnv = Credentials & { TOKEN_ENC_KEY: string };

export class TokenStore extends DurableObject<StoreEnv> {
  #queue: Promise<void> = Promise.resolve();
  #refresh?: Promise<string>;

  constructor(ctx: DurableObjectState, env: StoreEnv) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS auth (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      state TEXT, state_expires_at INTEGER, link TEXT
    )`);
  }

  // WHOOP network calls yield to other RPCs. Serialize relinks with refreshes too.
  #serialize<T>(work: () => Promise<T>) {
    const result = this.#queue.then(work);
    this.#queue = result.then(
      () => {},
      () => {},
    );
    return result;
  }

  #read(): StoredLink | null {
    const [row] = this.ctx.storage.sql
      .exec<{ link: string | null }>('SELECT link FROM auth WHERE id = 1')
      .toArray();
    return row?.link ? JSON.parse(row.link) : null;
  }

  async #save(link: StoredLink) {
    const updated = this.ctx.storage.sql.exec(
      'UPDATE auth SET link = ? WHERE id = 1',
      JSON.stringify(link),
    );
    if (updated.rowsWritten !== 1) throw new Error('Link reset');
    await this.ctx.storage.sync();
  }

  startLink() {
    const state = randomState();
    this.ctx.storage.sql.exec(
      `INSERT INTO auth (id, state, state_expires_at) VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET state = excluded.state, state_expires_at = excluded.state_expires_at`,
      state,
      Date.now() + 600_000,
    );
    return state;
  }

  async finishLink(
    state: string,
    code: string,
  ): Promise<'linked' | 'forbidden' | 'failed'> {
    // Consume atomically before any external I/O, including a failed exchange.
    const consumed = this.ctx.storage.sql.exec(
      'UPDATE auth SET state = NULL, state_expires_at = NULL WHERE state = ? AND state_expires_at > ?',
      state,
      Date.now(),
    );
    if (!consumed.rowsWritten || !code) return 'forbidden';
    return this.#serialize(async (): Promise<'linked' | 'forbidden'> => {
      const key = await importKey(this.env.TOKEN_ENC_KEY);
      const { owner_whoop_user_id, grant } = await linkGrant(this.env, code);
      const previous = this.#read();
      if (previous && previous.owner_whoop_user_id !== owner_whoop_user_id)
        return 'forbidden';
      await this.#save({
        owner_whoop_user_id,
        ...(await encrypted(key, grant)),
        linked_at: new Date().toISOString(),
        last_refresh_at: null,
        last_refresh_status: null,
      });
      return 'linked';
    }).catch((error: unknown) => {
      // Never include the exception text, URL, credentials or response body.
      const response = error instanceof WhoopResponseError ? error : null;
      console.log(
        JSON.stringify({
          event: 'whoop_callback',
          ok: false,
          stage: response?.stage ?? 'internal',
          status: response?.status ?? null,
        }),
      );
      return 'failed' as const;
    });
  }

  status() {
    const link = this.#read();
    return {
      linked: !!link,
      scope: link?.scope ?? null,
      access_token_expires_in_s: link
        ? Math.max(0, Math.floor((link.expires_at - Date.now()) / 1000))
        : null,
      last_refresh_at: link?.last_refresh_at ?? null,
      last_refresh_status: link?.last_refresh_status ?? null,
      linked_at: link?.linked_at ?? null,
    };
  }

  getAccessToken(force = false): Promise<string> {
    if (this.#refresh) return this.#refresh;
    const link = this.#read();
    if (!link) throw new Error('WHOOP is not linked');
    if (!force && link.expires_at > Date.now() + 300_000) {
      return importKey(this.env.TOKEN_ENC_KEY).then((key) =>
        open(key, link.access_token),
      );
    }
    this.#refresh = this.#serialize(() => this.#rotate()).finally(() => {
      this.#refresh = undefined;
    });
    return this.#refresh;
  }

  singletonDiagnostics(resource: 'profile' | 'body') {
    return singletonDiagnostics(new WhoopClient(this), resource).catch(
      diagnosticFailure,
    );
  }

  scanBatch(scan: Scan) {
    return scanBatch(new WhoopClient(this), scan).catch(diagnosticFailure);
  }

  // Keep tokens and upstream exceptions inside the object for admin and cron.
  async forceRefresh() {
    if (!this.#read()) return 'unlinked';
    try {
      await this.getAccessToken(true);
      return 'ok';
    } catch {
      return 'failed';
    }
  }

  async #rotate() {
    const link = this.#read();
    if (!link) throw new RefreshError();
    let next: StoredLink;
    let grant: Grant;
    try {
      const key = await importKey(this.env.TOKEN_ENC_KEY);
      const current = await open(key, link.refresh_token);
      grant = await refreshGrant(this.env, current, link.scope);
      next = {
        ...link,
        ...(await encrypted(key, grant)),
        last_refresh_at: new Date().toISOString(),
        last_refresh_status: 'ok',
      };
    } catch {
      await this.#save({
        ...link,
        last_refresh_at: new Date().toISOString(),
        last_refresh_status: 'failed',
      });
      throw new RefreshError();
    }
    // Never overwrite a rotated pair with the old tokens on a storage failure.
    await this.#save(next);
    return grant.access_token;
  }
}
