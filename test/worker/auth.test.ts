import resources from '../fixtures/whoop/resources.json' with { type: 'json' };
import { env, exports } from 'cloudflare:workers';
import {
  createExecutionContext,
  evictDurableObject,
  reset,
  runInDurableObject,
} from 'cloudflare:test';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import worker, { type Env } from '../../apps/worker/src/index.js';
import { importKey, open, seal } from '../../apps/worker/src/crypto.js';
import { RefreshError } from '../../apps/worker/src/token-store.js';
import {
  bindings,
  callback,
  code,
  grant,
  otherProfile,
  profile,
  scope,
} from '../fixtures/whoop.js';

const runtime = env as Env;
const store = () =>
  runtime.TOKEN_STORE.get(runtime.TOKEN_STORE.idFromName('owner'));
const base = new URL(callback).origin;
const headers = { Authorization: 'Bearer ' + bindings.ADMIN_TOKEN };
const connect = '/whoop/connect?code=' + bindings.SETUP_CODE;
const paths = [
  ['GET', connect],
  ['GET', '/whoop/callback'],
  ['GET', '/admin/status'],
  ['GET', '/admin/diagnostics'],
  ['POST', '/admin/refresh'],
];
const upstream = vi.fn<typeof fetch>();

function request(path: string, options?: RequestInit) {
  return (exports as { default: Fetcher }).default.fetch(base + path, {
    redirect: 'manual',
    ...options,
  });
}

beforeEach(() => {
  upstream
    .mockReset()
    .mockRejectedValue(new Error('Unexpected outbound request'));
  // Validate RequestInit in workerd before the mock can bypass runtime checks.
  vi.stubGlobal('fetch', (input: RequestInfo, init?: RequestInit) => {
    new Request(input, init);
    return upstream(input, init);
  });
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await reset();
});

async function start() {
  const response = await request(connect);
  expect(response.status).toBe(302);
  expect(response.headers.get('referrer-policy')).toBe('no-referrer');
  const url = new URL(response.headers.get('Location')!);
  expect(url.origin + url.pathname).toBe(
    'https://api.prod.whoop.com/oauth/oauth2/auth',
  );
  expect(Object.fromEntries(url.searchParams)).toEqual({
    response_type: 'code',
    client_id: bindings.WHOOP_CLIENT_ID,
    redirect_uri: callback,
    scope,
    state: expect.stringMatching(/^[\w-]{8}$/),
  });
  return url.searchParams.get('state')!;
}

function finish(state: string) {
  return request('/whoop/callback?' + new URLSearchParams({ state, code }));
}

async function link(lifetime = 3600) {
  const state = await start();
  upstream
    .mockImplementationOnce(async () => Response.json(grant(0, lifetime)))
    .mockImplementationOnce(async () => Response.json(profile));
  const response = await finish(state);
  expect(response.status).toBe(200);
  expect(await response.text()).toBe('WHOOP linked');
  return state;
}

async function stored() {
  return runInDurableObject(
    store(),
    (_instance, ctx) =>
      ctx.storage.sql.exec<{ link: string }>('SELECT link FROM auth').one()
        .link,
  );
}

test('AES-256-GCM uses fresh 12-byte IVs and authenticates ciphertext', async () => {
  const key = await importKey(bindings.TOKEN_ENC_KEY);
  const value = grant(0).access_token;
  const a = await seal(key, value);
  const b = await seal(key, value);
  expect(atob(a.iv)).toHaveLength(12);
  expect(a.iv).not.toBe(b.iv);
  expect(a.ciphertext).not.toBe(b.ciphertext);
  expect(await open(key, a)).toBe(value);
  await expect(open(key, { ...a, iv: b.iv })).rejects.toThrow();
  expect(() => importKey(btoa('s'.repeat(16)))).toThrow();
});

test('privacy and unknown routes work while every missing secret fails closed', async () => {
  for (const name of Object.keys(bindings)) {
    const missing = {
      ...bindings,
      TOKEN_STORE: runtime.TOKEN_STORE,
      OAUTH_KV: runtime.OAUTH_KV,
      [name]: undefined,
    };
    for (const [method, path] of paths) {
      const response = await worker.fetch(
        new Request(base + path, { method, headers }),
        missing,
        createExecutionContext(),
      );
      expect(response.status).toBe(503);
    }
  }
  expect((await request('/privacy')).status).toBe(200);
  expect((await request('/nope')).status).toBe(404);
  expect((await request('/admin/refresh')).status).toBe(404);
  expect((await request('/admin/reset', { method: 'POST' })).status).toBe(404);
  expect(upstream).not.toHaveBeenCalled();
});

test('wrong setup code and missing or invalid admin authorization are rejected', async () => {
  expect((await request('/whoop/connect?code=wrong')).status).toBe(403);
  for (const [method, path] of paths.slice(2)) {
    expect((await request(path, { method })).status).toBe(401);
    expect(
      (
        await request(path, {
          method,
          headers: { Authorization: 'Bearer wrong' },
        })
      ).status,
    ).toBe(401);
  }
  expect(upstream).not.toHaveBeenCalled();
});

test('unknown, expired and reused states cannot trigger an exchange', async () => {
  const state = await start();
  expect((await finish('unknown')).status).toBe(403);
  await runInDurableObject(store(), (_instance, ctx) => {
    ctx.storage.sql.exec('UPDATE auth SET state_expires_at = 0');
  });
  expect((await finish(state)).status).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
  const used = await link();
  expect((await finish(used)).status).toBe(403);
  expect(upstream).toHaveBeenCalledTimes(2);
});

test('a failed exchange still consumes state', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const state = await start();
  upstream.mockImplementationOnce(
    async () => new Response(null, { status: 400 }),
  );
  expect((await finish(state)).status).toBe(502);
  expect((await finish(state)).status).toBe(403);
  expect((await store().status()).linked).toBe(false);
  expect(log.mock.calls).toEqual([
    [
      JSON.stringify({
        event: 'whoop_callback',
        ok: false,
        stage: 'token',
        status: 400,
      }),
    ],
  ]);
  expect(upstream).toHaveBeenCalledTimes(1);
});

test('only the original profile can relink and stored tokens are sealed', async () => {
  await link();
  const previous = await stored();
  expect(previous).not.toContain(grant(0).access_token);
  expect(previous).not.toContain(grant(0).refresh_token);
  expect(upstream.mock.calls[0][0]).toBe(
    'https://api.prod.whoop.com/oauth/oauth2/token',
  );
  expect(
    Object.fromEntries(upstream.mock.calls[0][1]?.body as URLSearchParams),
  ).toEqual({
    client_id: bindings.WHOOP_CLIENT_ID,
    client_secret: bindings.WHOOP_CLIENT_SECRET,
    grant_type: 'authorization_code',
    code,
    redirect_uri: callback,
  });
  expect(upstream.mock.calls[1][0]).toBe(
    'https://api.prod.whoop.com/developer/v2/user/profile/basic',
  );
  upstream
    .mockImplementationOnce(async () => Response.json(grant(1)))
    .mockImplementationOnce(async () => Response.json(otherProfile));
  expect((await finish(await start())).status).toBe(403);
  expect(await stored()).toBe(previous);
  expect(await store().getAccessToken()).toBe(grant(0).access_token);
  upstream
    .mockImplementationOnce(async () => Response.json(grant(2)))
    .mockImplementationOnce(async () => Response.json(profile));
  expect((await finish(await start())).status).toBe(200);
  expect(await store().getAccessToken()).toBe(grant(2).access_token);
});

test('concurrent callers share one refresh and the next refresh after eviction uses only the rotated token', async () => {
  await link(300);
  upstream
    .mockClear()
    .mockImplementationOnce(async () => Response.json(grant(1)));
  const tokens = await Promise.all(
    Array.from({ length: 8 }, () => store().getAccessToken()),
  );
  expect(tokens).toEqual(Array(8).fill(grant(1).access_token));
  expect(upstream).toHaveBeenCalledTimes(1);
  await evictDurableObject(store());
  expect(await store().getAccessToken()).toBe(grant(1).access_token);
  upstream.mockImplementationOnce(async () => Response.json(grant(2)));
  const forced = await request('/admin/refresh', { method: 'POST', headers });
  expect(forced.status).toBe(200);
  expect(await forced.json()).toEqual({
    ...(await store().status()),
    access_token_expires_in_s: expect.any(Number),
    last_refresh_status: 'ok',
  });
  expect(upstream).toHaveBeenCalledTimes(2);
  for (const [i, [url, init]] of upstream.mock.calls.entries()) {
    expect(url).toBe('https://api.prod.whoop.com/oauth/oauth2/token');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeInstanceOf(URLSearchParams);
    expect(Object.fromEntries(init?.body as URLSearchParams)).toEqual({
      client_id: bindings.WHOOP_CLIENT_ID,
      client_secret: bindings.WHOOP_CLIENT_SECRET,
      grant_type: 'refresh_token',
      scope: 'offline',
      refresh_token: grant(i).refresh_token,
    });
  }
});

test('refresh failures are typed, persisted and never retried in a loop', async () => {
  await link(1);
  upstream
    .mockClear()
    .mockImplementationOnce(async () => new Response(null, { status: 400 }));
  await runInDurableObject(store(), async (instance) => {
    await expect(instance.getAccessToken()).rejects.toBeInstanceOf(
      RefreshError,
    );
  });
  expect(upstream).toHaveBeenCalledTimes(1);
  expect(await store().status()).toMatchObject({
    last_refresh_status: 'failed',
    last_refresh_at: expect.any(String),
  });
});

test('status exposes exactly six structural fields and cron forces one refresh with a safe log', async () => {
  await link();
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  upstream
    .mockClear()
    .mockImplementationOnce(async () => Response.json(grant(1)));
  await worker.scheduled({} as ScheduledController, runtime);
  expect(upstream).toHaveBeenCalledTimes(1);
  expect(log.mock.calls).toEqual([
    [JSON.stringify({ event: 'keepalive', ok: true, status: 'ok' })],
  ]);
  const response = await request('/admin/status', { headers });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    linked: true,
    scope,
    access_token_expires_in_s: expect.any(Number),
    last_refresh_status: 'ok',
    last_refresh_at: expect.any(String),
    linked_at: expect.any(String),
  });
});

test('overlapping forced refreshes share the pending request even with a fresh token', async () => {
  await link();
  await runInDurableObject(store(), async (instance) => {
    upstream
      .mockClear()
      .mockImplementationOnce(async () => Response.json(grant(1)));
    const forced = instance.getAccessToken(true);
    expect(instance.getAccessToken(true)).toBe(forced);
    expect(instance.getAccessToken()).toBe(forced);
    expect(await forced).toBe(grant(1).access_token);
  });
  expect(upstream).toHaveBeenCalledTimes(1);
});

test('admin refresh failure returns only structural status and allows a later manual retry', async () => {
  await link();
  upstream
    .mockClear()
    .mockImplementationOnce(async () => new Response(null, { status: 503 }));
  const failed = await request('/admin/refresh', { method: 'POST', headers });
  expect(failed.status).toBe(502);
  expect(await failed.json()).toEqual({
    ...(await store().status()),
    access_token_expires_in_s: expect.any(Number),
    last_refresh_status: 'failed',
  });
  expect(upstream).toHaveBeenCalledTimes(1);
  upstream.mockImplementationOnce(async () => Response.json(grant(1)));
  expect(
    (await request('/admin/refresh', { method: 'POST', headers })).status,
  ).toBe(200);
  expect((await store().status()).last_refresh_status).toBe('ok');
});

test('the runbook reset clears the owner, link and pending state', async () => {
  await link();
  const pending = await start();
  await runInDurableObject(store(), (_instance, ctx) => {
    ctx.storage.sql.exec('DELETE FROM auth WHERE id = 1');
  });
  expect((await finish(pending)).status).toBe(403);
  expect(await store().status()).toEqual({
    linked: false,
    scope: null,
    access_token_expires_in_s: null,
    last_refresh_at: null,
    last_refresh_status: null,
    linked_at: null,
  });
  upstream
    .mockImplementationOnce(async () => Response.json(grant(1)))
    .mockImplementationOnce(async () => Response.json(otherProfile));
  expect((await finish(await start())).status).toBe(200);
});

test.each(['token', 'profile'])(
  'rejects redirects at the %s endpoint without forwarding credentials',
  async (stage) => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    if (stage === 'profile')
      upstream.mockImplementationOnce(async () => Response.json(grant(0)));
    upstream.mockImplementationOnce(async () =>
      Response.redirect('https://example.invalid/', 307),
    );
    expect((await finish(await start())).status).toBe(502);
    expect(upstream).toHaveBeenCalledTimes(stage === 'profile' ? 2 : 1);
    for (const [, init] of upstream.mock.calls)
      expect(init?.redirect).toBe('manual');
    expect((await store().status()).linked).toBe(false);
    expect(log.mock.calls).toEqual([
      [
        JSON.stringify({
          event: 'whoop_callback',
          ok: false,
          stage,
          status: 307,
        }),
      ],
    ]);
  },
);

function mockResources(
  cyclePages = 1,
  profileResponse: unknown = resources.profile,
) {
  const { body, cycles, sleep, recovery, workout, cursors } = resources;
  let pages = 0;
  upstream.mockClear().mockImplementation(async (input) => {
    const url = new URL(String(input));
    switch (url.pathname) {
      case '/developer/v2/user/profile/basic':
        return Response.json(profileResponse);
      case '/developer/v2/user/measurement/body':
        return Response.json(body);
      case '/developer/v2/cycle': {
        if (pages > 0 && url.searchParams.get('nextToken') !== cursors[0])
          throw new Error('Missing cursor');
        return Response.json({
          records: cycles,
          next_token: ++pages < cyclePages ? cursors[0] : null,
        });
      }
      case '/developer/v2/cycle/' + cycles[0].id:
        return Response.json(cycles[0]);
      case '/developer/v2/recovery':
        return Response.json({ records: [recovery] });
      case '/developer/v2/activity/sleep':
        return Response.json({ records: [sleep] });
      case '/developer/v2/activity/workout':
        return Response.json({ records: [workout] });
      default:
        throw new Error('Unexpected path');
    }
  });
}

test('diagnostics allow only structural fields, never score numbers or identifiers', async () => {
  await link();
  mockResources();
  const response = await request('/admin/diagnostics', { headers });
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const singleton = {
    http_status: 200,
    records_returned: 1,
    pages: 1,
    earliest_start: null,
    latest_start: null,
    score_state_counts: { SCORED: 0, PENDING_SCORE: 0, UNSCORABLE: 0 },
  };
  const one = (start: string) => ({
    ...singleton,
    earliest_start: start,
    latest_start: start,
    truncated: false,
    score_state_counts: { SCORED: 1, PENDING_SCORE: 0, UNSCORABLE: 0 },
  });
  expect(await response.json()).toStrictEqual({
    profile: {
      ...singleton,
      fields_present: ['email', 'first_name', 'last_name', 'user_id'],
    },
    body: {
      ...singleton,
      fields_present: ['height_meter', 'max_heart_rate', 'weight_kilogram'],
    },
    cycles: {
      ...one(resources.cycles[0].start),
      earliest_start: resources.cycles[2].start,
      records_returned: 3,
      detail_http_status: 200,
      score_state_counts: { SCORED: 1, PENDING_SCORE: 1, UNSCORABLE: 1 },
      step_count_present: 1,
      step_count_null: 1,
      step_count_absent: 1,
    },
    recovery: { ...one(resources.sleep.start), unmatched_starts: 0 },
    sleep: one(resources.sleep.start),
    workouts: one(resources.workout.start),
  });
  const queries = upstream.mock.calls
    .map(([url]) => new URL(String(url)).searchParams)
    .filter((query) => query.has('limit'));
  expect(queries).toHaveLength(4);
  for (const query of queries) {
    expect(
      Date.parse(query.get('end')!) - Date.parse(query.get('start')!),
    ).toBe(30 * 86400000);
  }
});

test('all spans multiple RPC batches and never returns cursors or joins', async () => {
  await link();
  mockResources(11);
  const response = await request('/admin/diagnostics?range=all', { headers });
  expect(response.status).toBe(200);
  const result = await response.json<{ cycles: object }>();
  expect(result.cycles).toMatchObject({
    pages: 11,
    records_returned: 33,
    step_count_present: 11,
    truncated: false,
  });
  expect(JSON.stringify(result)).not.toContain(resources.cursors[0]);
  expect(
    upstream.mock.calls.every(
      ([url]) => !new URL(String(url)).searchParams.has('start'),
    ),
  ).toBe(true);
  expect(upstream).toHaveBeenCalledTimes(17);
});

test('diagnostics reject bad ranges before fetching and suppress upstream failures', async () => {
  await link();
  upstream.mockClear();
  expect(
    (await request('/admin/diagnostics?range=invalid', { headers })).status,
  ).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
  upstream.mockImplementation(async () =>
    Response.json(resources, { status: 500 }),
  );
  const response = await request('/admin/diagnostics?range=180d', { headers });
  expect(response.status).toBe(502);
  for (const block of Object.values(
    await response.json<Record<string, unknown>>(),
  )) {
    expect(block).toStrictEqual({
      failed: true,
      http_status: 500,
      failed_status: 500,
    });
  }
});

test('invalid upstream records expose only schema keys and status codes', async () => {
  await link();
  mockResources(1, resources.body);
  const response = await request('/admin/diagnostics?range=180d', { headers });
  expect(response.status).toBe(502);
  const report = await response.json<{ profile: object }>();
  expect(report.profile).toStrictEqual({
    failed: true,
    http_status: 200,
    failed_status: 200,
    invalid_fields: ['user_id', 'email', 'first_name', 'last_name'],
  });
  const query = new URL(
    String(
      upstream.mock.calls.find(([url]) => String(url).includes('limit='))![0],
    ),
  ).searchParams;
  expect(Date.parse(query.get('end')!) - Date.parse(query.get('start')!)).toBe(
    180 * 86400000,
  );
});
