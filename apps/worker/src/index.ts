import { oauthRoute } from './mcp/oauth.js';
import { owner, type Env } from './env.js';
import { diagnostics } from './whoop/diagnostics.js';
import { matches } from './crypto.js';
import { TokenStore } from './token-store.js';
import { authorize } from './whoop.js';

export { TokenStore, type Env };
export { Authorizer } from './mcp/oauth.js';

function configured(env: Env) {
  return !!(
    env.WHOOP_CLIENT_ID &&
    env.WHOOP_CLIENT_SECRET &&
    env.TOKEN_ENC_KEY &&
    env.SETUP_CODE &&
    env.ADMIN_TOKEN
  );
}

const privacy = `This WHOOP integration is for one person's personal use. After owner approval, ChatGPT can request read-only WHOOP data through five tools. Results are sent to ChatGPT and are subject to its data controls. This Worker never stores measurements. It stores ChatGPT authorization grants and temporary sign-in state. The link retains the owner identifier, encrypted OAuth tokens and authorization metadata. Revoke access in WHOOP app settings. The owner can also clear the link using the reset instructions in the runbook.`;

const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

function plain(status: number, message: string) {
  return new Response(message, { status, headers });
}

async function route(request: Request, env: Env) {
  const { pathname, searchParams } = new URL(request.url);
  const path = request.method + ' ' + pathname;
  if (path === 'GET /privacy') return plain(200, privacy);
  if (
    ![
      'GET /whoop/connect',
      'GET /whoop/callback',
      'GET /admin/status',
      'GET /admin/diagnostics',
      'POST /admin/refresh',
    ].includes(path)
  ) {
    return plain(404, 'Not found');
  }
  if (!configured(env)) return plain(503, 'Unavailable');

  if (path === 'GET /whoop/connect') {
    if (!(await matches(searchParams.get('code') ?? '', env.SETUP_CODE)))
      return plain(403, 'Forbidden');
    const state = await owner(env).startLink();
    return new Response(null, {
      status: 302,
      headers: { ...headers, Location: authorize(env.WHOOP_CLIENT_ID, state) },
    });
  }
  if (path === 'GET /whoop/callback') {
    const linked = await owner(env).finishLink(
      searchParams.get('state') ?? '',
      searchParams.get('code') ?? '',
    );
    if (linked === 'failed') return plain(502, 'Unavailable');
    return linked === 'linked'
      ? plain(200, 'WHOOP linked')
      : plain(403, 'Forbidden');
  }

  if (
    !(await matches(
      request.headers.get('Authorization') ?? '',
      'Bearer ' + env.ADMIN_TOKEN,
    ))
  ) {
    return plain(401, 'Unauthorized');
  }
  const store = owner(env);
  if (path === 'GET /admin/diagnostics') {
    const range = searchParams.get('range') ?? '30d';
    if (range !== '30d' && range !== '180d' && range !== 'all')
      return plain(400, 'Invalid range');
    const report = await diagnostics(store, range);
    const failed = Object.values(report).some((block) => 'failed' in block);
    return Response.json(report, { status: failed ? 502 : 200, headers });
  }
  if (path === 'POST /admin/refresh' && (await store.forceRefresh()) !== 'ok') {
    return Response.json(await store.status(), { status: 502, headers });
  }
  return Response.json(await store.status(), { headers });
}

export default {
  async fetch(request, env, ctx) {
    try {
      return (
        (await oauthRoute(request, env, ctx)) ?? (await route(request, env))
      );
    } catch {
      return plain(502, 'Unavailable');
    }
  },

  async scheduled(_event, env) {
    let status = 'unconfigured';
    if (configured(env)) {
      try {
        status = await owner(env).forceRefresh();
      } catch {
        status = 'failed';
      }
    }
    console.log(
      JSON.stringify({ event: 'keepalive', ok: status === 'ok', status }),
    );
  },
} satisfies ExportedHandler<Env>;
