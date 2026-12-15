import { CfWorkerJsonSchemaValidator } from '@modelcontextprotocol/server/validators/cf-worker';
import { env, exports } from 'cloudflare:workers';
import {
  reset,
  runInDurableObject,
  createExecutionContext,
} from 'cloudflare:test';
import { beforeEach, afterEach, expect, test, vi } from 'vitest';
import { OAuthAuthorizationServer } from '@cloudflare/workers-oauth-provider';
import type { Env } from '../../apps/worker/src/index.js';
import { issuer, mcpCallback } from '../../apps/worker/src/whoop.js';
import {
  code,
  profile,
  otherProfile,
  grant,
  scope,
} from '../fixtures/whoop.js';
import {
  client_id,
  redirect_uri,
  document,
  verifier,
  range,
  paths,
  badBody,
} from '../fixtures/mcp.js';
import data from '../fixtures/whoop/resources.json' with { type: 'json' };

const runtime = env as Env;
const store = () => runtime.TOKEN_STORE.getByName('owner');
const resource = issuer + '/mcp';
const upstream = vi.fn<typeof fetch>();
let identity = profile;
let revision = 0;
const send = (path: string, init?: RequestInit) =>
  (exports as { default: Fetcher }).default.fetch(issuer + path, {
    redirect: 'manual',
    ...init,
  });

beforeEach(() => {
  revision = 0;
  identity = profile;
  upstream.mockReset().mockImplementation(async (input, init) => {
    const req = new Request(input, init);
    if (req.url === client_id) return Response.json(document);
    const url = new URL(req.url);
    if (url.origin !== 'https://api.prod.whoop.com')
      throw new Error('Unexpected host');
    if (url.pathname === '/oauth/oauth2/token') {
      const fields = await req.formData();
      if (
        fields.get('grant_type') === 'authorization_code' &&
        revision === 1 &&
        fields.get('redirect_uri') !== mcpCallback
      )
        throw new Error('Incorrect relink callback');
      return Response.json(grant(++revision));
    }
    if (url.pathname === '/developer/v2/user/profile/basic')
      return Response.json(identity);
    if (url.pathname === '/developer/v2/user/measurement/body')
      return Response.json(data.body);
    const records = paths[url.pathname.slice('/developer/v2'.length)];
    if (!records) throw new Error('Unexpected path');
    return Response.json({ records });
  });
  vi.stubGlobal('fetch', upstream);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await reset();
});

async function link() {
  expect(await store().finishLink(await store().startLink(), code)).toBe(
    'linked',
  );
}
async function params(overrides: Record<string, string> = {}) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  );
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  return new URLSearchParams({
    client_id,
    redirect_uri,
    resource,
    response_type: 'code',
    scope: 'whoop:read offline_access',
    state: 'synthetic',
    code_challenge_method: 'S256',
    code_challenge: challenge,
    ...overrides,
  });
}
function cookie(response: Response, prefix = '__Host-') {
  const pair = response.headers
    .getAll('Set-Cookie')
    .find((value) => value.startsWith(prefix));
  if (!pair) throw new Error('Missing cookie');
  return pair.split(';')[0];
}
async function approve() {
  const page = await send('/authorize?' + (await params()));
  expect(page.status).toBe(200);
  const html = await page.text();
  expect(html).toContain('read-only');
  const handle = /name="handle" value="([^"]+)"/.exec(html)![1];
  const next = await send('/authorize', {
    method: 'POST',
    body: new URLSearchParams({ handle, decision: 'approve' }),
    headers: { Cookie: cookie(page), Origin: issuer },
  });
  expect(next.status).toBe(303);
  const url = new URL(next.headers.get('Location')!);
  const state = url.searchParams.get('state')!;
  expect(state).toMatch(/^[\w-]{8}$/);
  expect(
    url.searchParams.get('redirect_uri') === mcpCallback &&
      url.searchParams.get('scope') === scope,
  ).toBe(true);
  const headers = { Cookie: cookie(next, '__Host-whoop-') };
  const path = '/oauth/whoop-callback?' + new URLSearchParams({ state, code });
  return () => send(path, { headers });
}
async function authorize() {
  await link();
  const finish = await approve();
  const response = await finish();
  expect(response.status).toBe(302);
  const url = new URL(response.headers.get('Location')!);
  expect(url.origin + url.pathname).toBe(redirect_uri);
  expect(url.searchParams.get('iss')).toBe(issuer);
  expect(url.searchParams.get('state')).toBe('synthetic');
  const issued = url.searchParams.get('code');
  if (!issued) throw new Error('Missing authorization code');
  expect((await finish()).status).toBe(403);
  expect((await store().getAccessToken()) === grant(2).access_token).toBe(true);
  return issued;
}
type Tokens = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
};
async function exchange(fields: Record<string, string>) {
  return send('/oauth/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id, resource, ...fields }),
  });
}
async function tokens() {
  const response = await exchange({
    grant_type: 'authorization_code',
    code: await authorize(),
    redirect_uri,
    code_verifier: verifier,
  });
  expect(response.status).toBe(200);
  const result = await response.json<Tokens>();
  expect(result.expires_in).toBe(3600);
  expect(!!result.access_token && !!result.refresh_token).toBe(true);
  return result;
}

test('discovery, challenge and disabled registration', async () => {
  for (const suffix of ['', '/mcp']) {
    const res = await send('/.well-known/oauth-protected-resource' + suffix);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      resource,
      authorization_servers: [issuer],
    });
  }
  const meta = await (
    await send('/.well-known/oauth-authorization-server')
  ).json();
  expect(meta).toMatchObject({
    issuer,
    code_challenge_methods_supported: ['S256'],
    client_id_metadata_document_supported: true,
    grant_types_supported: ['authorization_code', 'refresh_token'],
  });
  expect(meta).not.toHaveProperty('registration_endpoint');
  const denied = await send('/mcp', { method: 'POST' });
  expect(denied.status).toBe(401);
  expect(denied.headers.get('WWW-Authenticate')).toContain(
    'resource_metadata="' + issuer + '/.well-known/oauth-protected-resource',
  );
});
test('reject untrusted clients, redirects, audiences and non-S256 flows before lookup', async () => {
  for (const fields of [
    { client_id: 'https://other.invalid/oauth/client.json' },
    { client_id: client_id + '?other' },
    { redirect_uri: redirect_uri + '.invalid' },
    { resource: issuer },
    { response_type: 'token' },
    { code_challenge_method: 'plain' },
    { code_challenge: '' },
  ]) {
    expect((await send('/authorize?' + (await params(fields)))).status).toBe(
      400,
    );
  }
  for (const grant_type of ['password', 'client_credentials'])
    expect((await exchange({ grant_type })).status).toBe(400);
  expect(
    (
      await exchange({
        grant_type: 'authorization_code',
        client_id: 'https://other.invalid/client.json',
      })
    ).status,
  ).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
});
test('unlinked owner cannot be established via ChatGPT', async () => {
  const finish = await approve();
  expect((await finish()).status).toBe(403);
  expect((await store().status()).linked).toBe(false);
});
test('another WHOOP user cannot replace the grant or receive a code', async () => {
  await link();
  const finish = await approve();
  identity = otherProfile;
  const denied = await finish();
  expect(denied.status).toBe(403);
  expect(denied.headers.has('location')).toBe(false);
  expect((await store().getAccessToken()) === grant(1).access_token).toBe(true);
});
test('expired WHOOP state fails closed', async () => {
  await link();
  const finish = await approve();
  await runInDurableObject(store(), (_instance, ctx) => {
    ctx.storage.sql.exec('UPDATE pending_mcp SET expires=0');
  });
  expect((await finish()).status).toBe(403);
});
test('owner relinks, state cannot replay and refresh rotates', async () => {
  const first = await tokens();
  const response = await exchange({
    grant_type: 'refresh_token',
    refresh_token: first.refresh_token,
  });
  expect(response.status).toBe(200);
  const next = await response.json<Tokens>();
  expect(
    !!next.refresh_token && next.refresh_token !== first.refresh_token,
  ).toBe(true);
});

type Tool = {
  name: string;
  annotations: Record<string, boolean>;
  inputSchema: object;
  outputSchema: Record<string, unknown>;
};
type Result = {
  tools: Tool[];
  instructions: string;
  isError?: boolean;
  content: { text: string }[];
  structuredContent: { records: Record<string, unknown>[]; truncated: boolean };
};
async function rpc(token: string, method: string, params: object) {
  const response = await send('/mcp', {
    method: 'POST',
    headers: {
      Host: new URL(issuer).host,
      Authorization: 'Bearer ' + token,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
      'MCP-Protocol-Version': '2025-11-25',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  const body = await response.text();
  const json =
    body
      .split('\n')
      .find((line) => line.startsWith('data:'))
      ?.slice(5) ?? body;
  const message = JSON.parse(json) as {
    result: Result;
    error?: { code: number };
  };
  expect(message.error?.code).toBeUndefined();
  return message.result;
}
const call = (token: string, name: string, args: object = {}) =>
  rpc(token, 'tools/call', { name, arguments: args });

test('initialize → tools/list → tools/call with each advertised output schema and structural logs only', async () => {
  const { access_token } = await tokens();
  const init = await rpc(access_token, 'initialize', {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'synthetic', version: '1' },
  });
  expect(init.instructions.length).toBeLessThanOrEqual(512);
  const { tools } = await rpc(access_token, 'tools/list', {});
  expect(tools.map((t) => t.name).sort()).toEqual([
    'get_body_measurements',
    'get_daily_summary',
    'get_data_coverage',
    'list_sleeps',
    'list_workouts',
  ]);
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const validator = new CfWorkerJsonSchemaValidator();
  for (const tool of tools) {
    expect(tool.annotations).toEqual({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    });
    expect(tool.inputSchema).toBeDefined();
    const args = ['get_body_measurements', 'get_data_coverage'].includes(
      tool.name,
    )
      ? {}
      : range;
    const result = await call(access_token, tool.name, args);
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text.length).toBeGreaterThan(0);
    const output = result.structuredContent;
    expect(validator.getValidator(tool.outputSchema)(output).valid).toBe(true);
    expect(JSON.stringify(output)).not.toMatch(
      /user_id|first_name|last_name|email|sleep_id|cycle_id/,
    );
    expect(output.truncated).toBe(false);
    const [first, second, third] = output.records;
    if (tool.name === 'get_daily_summary') {
      expect(first).toMatchObject({
        step_count: data.cycles[0].step_count,
        recovery_score_pct: data.recovery.score.recovery_score,
        naps: 1,
        time_in_bed_min:
          data.sleep.score.stage_summary.total_in_bed_time_milli / 60000,
        spo2_pct: null,
      });
      expect(second).toMatchObject({
        step_count: null,
        strain: null,
        score_state: 'PENDING_SCORE',
        sleep_need_min: null,
      });
      expect(third).toMatchObject({
        step_count: null,
        score_state: 'UNSCORABLE',
      });
    }
    if (tool.name === 'list_sleeps') expect(output.records.length).toBe(1);
    if (tool.name === 'get_data_coverage')
      expect(result.content[0].text).toContain('Healthspan');
    if (tool.name === 'list_workouts') expect(first.distance_m).toBeNull();
    if (tool.name === 'get_body_measurements')
      expect(first.weight_kg).toBe(data.body.weight_kilogram);
    const [line] = log.mock.calls.at(-1)!;
    expect(JSON.parse(line)).toEqual({
      event: 'mcp',
      tool: tool.name,
      ok: true,
      ms: expect.any(Number),
      records: output.records.length,
    });
  }
  expect(log).toHaveBeenCalledTimes(5);
  log.mockRestore();
  console.info('tools/list', JSON.stringify({ tools }));
});

test('inclusive dates, filters, nullable fields and clear range errors', async () => {
  const { access_token } = await tokens();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const list = await call(access_token, 'list_sleeps', {
    ...range,
    include_naps: true,
  });
  expect(list.structuredContent.records.length).toBe(2);
  const url = new URL(String(upstream.mock.calls.at(-1)![0]));
  expect(url.searchParams.get('start')).toBe('2025-01-01T00:00:00.000Z');
  expect(url.searchParams.get('end')).toBe('2025-01-04T00:00:00.000Z');
  const filtered = await call(access_token, 'list_workouts', {
    ...range,
    sport_name: 'other',
  });
  expect(filtered.structuredContent.records.length).toBe(0);
  const days = (n: number) => ({
    ...range,
    end_date: new Date(Date.parse(range.start_date) + (n - 1) * 86400000)
      .toISOString()
      .slice(0, 10),
  });
  expect(
    (await call(access_token, 'list_workouts', days(400))).isError,
  ).toBeFalsy();
  const long = await call(access_token, 'list_workouts', days(401));
  expect(long.isError).toBe(true);
  expect(long.content[0].text).toMatch(/split/i);
  upstream.mockImplementationOnce(async () =>
    Response.json({ height_meter: null }),
  );
  expect(
    (await call(access_token, 'get_body_measurements')).structuredContent
      .records[0],
  ).toEqual({ height_m: null, weight_kg: null, max_hr_bpm: null });
});

test('WHOOP failures are sanitized and refresh failures direct the owner to reconnect', async () => {
  const { access_token } = await tokens();
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  upstream.mockImplementationOnce(
    async () => new Response(badBody, { status: 500 }),
  );
  const error = await call(access_token, 'get_body_measurements');
  expect(error.isError).toBe(true);
  expect(JSON.stringify(error).includes(badBody)).toBe(false);
  upstream.mockImplementation(
    async () => new Response(badBody, { status: 401 }),
  );
  const broken = await call(access_token, 'get_body_measurements');
  expect(broken.isError).toBe(true);
  expect(broken.content[0].text).toMatch(/connect link.*RUNBOOK/);
  expect(JSON.stringify([broken, log.mock.calls]).includes(badBody)).toBe(
    false,
  );
});
test('a valid token for a different resource is rejected at /mcp', async () => {
  await link();
  const other = issuer + '/other';
  const alt = new OAuthAuthorizationServer<Env>({
    issuer,
    resources: [other],
    clientIdMetadataDocumentEnabled: true,
    onError: () => {},
  });
  const api = alt.getOAuthApi(runtime);
  const request = await api.parseAuthRequest(
    new Request(issuer + '/authorize?' + (await params({ resource: other }))),
  );
  const binding = await runInDurableObject(
    store(),
    (_instance, ctx) =>
      ctx.storage.sql
        .exec<{ b: string }>(
          "SELECT json_extract(link,'$.mcpBinding') b FROM auth",
        )
        .one().b,
  );
  const auth = await api.completeAuthorization({
    request,
    userId: 'owner',
    scope: request.scope,
    metadata: {},
    props: { binding },
  });
  const body = new URLSearchParams({
    resource: other,
    client_id,
    grant_type: 'authorization_code',
    redirect_uri,
    code_verifier: verifier,
    code: new URL(auth.redirectTo).searchParams.get('code')!,
  });
  const exchange = await alt.fetch(
    new Request(issuer + '/oauth/token', { method: 'POST', body }),
    runtime,
    createExecutionContext(),
  );
  expect(exchange.status).toBe(200);
  const { access_token } = await exchange.json<Tokens>();
  expect(!!(await alt.validateToken(other, access_token, runtime))).toBe(true);
  expect(
    (
      await send('/mcp', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + access_token },
      })
    ).status,
  ).toBe(401);
});

test('consent is browser-bound and denial returns issuer and state without a code', async () => {
  const page = await send('/authorize?' + (await params()));
  const handle = /name="handle" value="([^"]+)"/.exec(await page.text())![1];
  const post = (decision: string, browser: string) =>
    send('/authorize', {
      method: 'POST',
      body: new URLSearchParams({ handle, decision }),
      headers: { Origin: issuer, Cookie: browser },
    });
  expect((await post('approve', '')).status).toBe(403);
  const cancel = await post('deny', cookie(page));
  expect(cancel.status).toBe(303);
  const result = new URL(cancel.headers.get('location')!).searchParams;
  expect(result.get('error')).toBe('access_denied');
  expect(result.get('iss')).toBe(issuer);
  expect(result.get('state')).toBe('synthetic');
  expect(result.has('code')).toBe(false);
  expect((await post('approve', cookie(page))).status).toBe(403);
});

test('token exchange requires the exact audience and correct PKCE verifier', async () => {
  const fields = {
    grant_type: 'authorization_code',
    code: await authorize(),
    redirect_uri,
    code_verifier: verifier,
  };
  expect((await exchange({ ...fields, resource: issuer })).status).toBe(400);
  expect(
    (await exchange({ ...fields, code_verifier: verifier + 'x' })).status,
  ).toBe(400);
});

test('runbook revocation invalidates access and refresh and preserves the WHOOP link', async () => {
  const { access_token, refresh_token } = await tokens();
  await runInDurableObject(store(), (_instance, ctx) => {
    ctx.storage.sql.exec('DELETE FROM pending_mcp');
    ctx.storage.sql.exec(
      "UPDATE auth SET link = json_remove(link, '$.mcpBinding') WHERE id = 1",
    );
  });
  expect((await store().status()).linked).toBe(true);
  const res = await send('/mcp', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + access_token },
  });
  expect(res.status).toBe(401);
  expect(
    (await exchange({ grant_type: 'refresh_token', refresh_token })).status,
  ).toBe(400);
});

test('tool follows batch cursors until the page cap and reports truncation', async () => {
  const { access_token } = await tokens();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  let pages = 0;
  upstream.mockImplementation(async (input) => {
    if (
      pages > 0 &&
      new URL(String(input)).searchParams.get('nextToken') !== data.cursors[0]
    )
      throw new Error('Missing cursor');
    pages++;
    return Response.json({
      records: [data.workout],
      next_token: data.cursors[0],
    });
  });
  const result = await call(access_token, 'list_workouts', range);
  expect(result.structuredContent.truncated).toBe(true);
  expect(result.structuredContent.records.length).toBe(80);
  expect(pages).toBe(80);
});

test('one UTC day joins the corresponding overnight sleep and recovery only by cycle', async () => {
  const { access_token } = await tokens();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  upstream.mockImplementation(async (input) => {
    const url = new URL(String(input));
    const records = paths[url.pathname.slice('/developer/v2'.length)] as {
      start?: string;
    }[];
    const start = Date.parse(url.searchParams.get('start')!);
    const end = Date.parse(url.searchParams.get('end')!);
    return Response.json({
      records: records.filter((r) => {
        const at = Date.parse(r.start ?? data.sleep.start);
        return at >= start && at < end;
      }),
    });
  });
  const result = await call(access_token, 'get_daily_summary', {
    ...range,
    start_date: range.end_date,
  });
  expect(result.structuredContent.records.length).toBe(1);
  const row = result.structuredContent.records[0];
  expect(row.sleep_score_state).toBe(data.sleep.score_state);
  expect(row.recovery_score_state).toBe(data.recovery.score_state);
});
