import {
  AuthorizationError,
  OAuthError,
  OAuthAuthorizationServer,
  OAuthResourceServer,
  insufficientScope,
  type AuthorizationServerBinding,
} from '@cloudflare/workers-oauth-provider';
import { WorkerEntrypoint, exports } from 'cloudflare:workers';
import { owner, type Env } from '../env.js';
import { authorize, issuer, mcpCallback } from '../whoop.js';
import { serve } from './server.js';

const resource = issuer + '/mcp';
const metadata = '/.well-known/oauth-protected-resource';
const read = 'whoop:read';
const scopes = [read, 'offline_access'];
const month = 30 * 86400;
type Props = { binding: string };

const authorization = new OAuthAuthorizationServer<Env>({
  issuer,
  resources: [resource],
  scopesSupported: scopes,
  clientIdMetadataDocumentEnabled: true,
  clientIdMetadataDocumentFallback: false,
  accessTokenTTL: 3600,
  refreshTokenTTL: month,
  refreshTokenIdleTTL: month,
  async tokenExchangeCallback({ env, props }) {
    if (!(await owner(env).hasBinding(props.binding)))
      throw new OAuthError('invalid_grant', {
        description: 'Reconnect WHOOP.',
      });
  },
  onError: () => {}, // Suppress provider diagnostics containing request details.
});

// Only the loopback binding exposes validation. No public introspection route.
export class Authorizer extends WorkerEntrypoint<Env> {
  async validateToken(audience: string, token: string) {
    const valid = await authorization.validateToken<Props>(
      audience,
      token,
      this.env,
    );
    if (!valid || !(await owner(this.env).hasBinding(valid.props.binding)))
      return null;
    return valid;
  }
}

const protectedServer = new OAuthResourceServer<Env, Props>({
  resourceMetadata: { resource, authorization_servers: [issuer] },
  requiredScopes: [read],
  validateToken: () =>
    (exports as { Authorizer: AuthorizationServerBinding<Props> }).Authorizer
      .validateToken,
  handler: {
    fetch(request, env, ctx) {
      if (!ctx.auth.scope.includes(read))
        return insufficientScope(ctx.auth, [read]);
      return serve(request, env, ctx, ctx.props.binding);
    },
  },
});

function clientAllowed(id: string | null, redirect?: string | null) {
  const match =
    /^https:\/\/chatgpt\.com\/oauth\/(?:([a-zA-Z0-9_-]+)\/)?client\.json$/.exec(
      id ?? '',
    );
  if (!match) return false;
  return (
    redirect === undefined ||
    redirect ===
      (match[1]
        ? 'https://chatgpt.com/connector/oauth/' + match[1]
        : 'https://chatgpt.com/connector_platform_oauth_redirect')
  );
}
function invalid(status = 400) {
  return Response.json(
    { error: status === 403 ? 'access_denied' : 'invalid_request' },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function consent(request: Request, env: Env, url: URL) {
  const api = authorization.getOAuthApi(env);
  if (request.method === 'GET') {
    const query = url.searchParams;
    // Reject before a CIMD lookup, including duplicate or ambiguous parameters.
    if (
      [...query.keys()].some((k) => query.getAll(k).length !== 1) ||
      !clientAllowed(query.get('client_id'), query.get('redirect_uri')) ||
      query.get('response_type') !== 'code' ||
      query.get('resource') !== resource ||
      query.get('code_challenge_method') !== 'S256' ||
      !/^[\w-]{43}$/.test(query.get('code_challenge') ?? '')
    )
      return invalid();
    const parsed = await api.parseAuthRequest(request);
    if (parsed.scope.some((item) => !scopes.includes(item))) return invalid();
    const { handle, headers } = await api.beginConsent(parsed);
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
    headers.set('Referrer-Policy', 'same-origin');
    return new Response(
      `<!doctype html><html lang="en"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Connect WHOOP to ChatGPT</title><h1>Allow ChatGPT to read WHOOP?</h1>
      <p>ChatGPT (chatgpt.com) will have ongoing read-only access to your cycles, recovery, sleep, workouts and body measurements. Only the linked owner can sign in.</p>
      <form method="post" action="/authorize"><input type="hidden" name="handle" value="${handle}">
      <button name="decision" value="approve">Continue to WHOOP</button>
      <button name="decision" value="deny">Cancel</button></form></html>`,
      { headers },
    );
  }
  if (request.method !== 'POST' || request.headers.get('Origin') !== issuer)
    return invalid(403);
  const form = await request.formData();
  const handle = String(form.get('handle') ?? '');
  if (form.get('decision') === 'deny') {
    const { headers } = await api.denyConsent(request, handle);
    headers.set('Referrer-Policy', 'no-referrer');
    return new Response(null, { status: 303, headers });
  }
  if (form.get('decision') !== 'approve') return invalid(403);
  const approved = await api.approveConsent(request, handle);
  const browser = crypto.randomUUID();
  const state = await owner(env).startMcp(approved.request, browser);
  const { headers } = approved;
  headers.append('Set-Cookie', cookie(state, browser));
  headers.set('Location', authorize(env.WHOOP_CLIENT_ID, state, mcpCallback));
  headers.set('Referrer-Policy', 'no-referrer');
  return new Response(null, { status: 303, headers });
}

function cookie(state: string, browser: string) {
  return `__Host-whoop-${state}=${browser}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${browser ? 600 : 0}`;
}

async function callback(request: Request, env: Env, query: URLSearchParams) {
  const state = query.get('state') ?? '';
  if (!/^[\w-]{8}$/.test(state)) return invalid(403);
  const prefix = '__Host-whoop-' + state + '=';
  const browser = request.headers
    .get('Cookie')
    ?.split(/;\s*/)
    .find((c) => c.startsWith(prefix))
    ?.slice(prefix.length);
  if (!browser) return invalid(403);
  const pending = await owner(env).finishMcp(
    state,
    browser,
    query.get('code') ?? '',
  );
  if (pending === 'forbidden') return invalid(403);
  if (pending === 'failed')
    return new Response('WHOOP sign-in failed', { status: 502 });
  const { redirectTo } = await authorization
    .getOAuthApi(env)
    .completeAuthorization({
      request: pending.request,
      userId: 'owner',
      metadata: {},
      props: { binding: pending.binding },
      scope: [...new Set([read, ...pending.request.scope])],
    });
  return new Response(null, {
    status: 302,
    headers: {
      Location: redirectTo,
      'Set-Cookie': cookie(state, ''),
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

async function allowedExchange(request: Request) {
  if (
    request.headers.has('Authorization') ||
    request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
      'application/x-www-form-urlencoded'
  )
    return false;
  const form = await request.clone().formData();
  const grant = form.get('grant_type');
  if (
    form.getAll('client_id').length !== 1 ||
    !clientAllowed(
      String(form.get('client_id')),
      form.has('redirect_uri') ? String(form.get('redirect_uri')) : undefined,
    )
  )
    return false;
  if (!grant && form.has('token')) return true; // RFC 7009
  return (
    (grant === 'authorization_code' || grant === 'refresh_token') &&
    form.getAll('resource').length === 1 &&
    form.get('resource') === resource
  );
}

export async function oauthRoute(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
) {
  const url = new URL(request.url);
  if (url.origin !== issuer) return;
  const path = url.pathname;
  // Also serve the provider's resource-specific RFC 9728 document at the root.
  if (path === metadata) url.pathname = metadata + '/mcp';
  if (path === '/mcp' || url.pathname === metadata + '/mcp') {
    return protectedServer.fetch(
      path === metadata ? new Request(url, request) : request,
      env,
      ctx,
    );
  }
  if (
    path === '/.well-known/oauth-authorization-server' ||
    path === '/oauth/token'
  ) {
    if (
      path === '/oauth/token' &&
      request.method === 'POST' &&
      !(await allowedExchange(request))
    )
      return invalid();
    return authorization.fetch(request, env, ctx);
  }
  try {
    if (path === '/authorize') return await consent(request, env, url);
    if (path === '/oauth/whoop-callback' && request.method === 'GET')
      return await callback(request, env, url.searchParams);
  } catch (error) {
    if (error instanceof AuthorizationError)
      return invalid(request.method === 'POST' ? 403 : 400);
    throw error;
  }
}
