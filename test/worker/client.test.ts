import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  WhoopClient,
  WhoopDataError,
} from '../../apps/worker/src/whoop/client.js';
import { grant } from '../fixtures/whoop.js';
import resources from '../fixtures/whoop/resources.json' with { type: 'json' };

const upstream = vi.fn<typeof fetch>();
const getAccessToken = vi.fn(
  async (force = false) => grant(force ? 1 : 0).access_token,
);
const client = new WhoopClient({ getAccessToken });
const { cycles, cursors, profile } = resources;

beforeEach(() => {
  upstream.mockReset();
  getAccessToken.mockClear();
  vi.stubGlobal('fetch', upstream);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('three GET pages retain bounds and use encoded nextToken with a fresh token lookup per call', async () => {
  for (const [i, cycle] of cycles.entries()) {
    upstream.mockResolvedValueOnce(
      Response.json({ records: [cycle], next_token: cursors[i] ?? null }),
    );
  }
  const start = cycles[2].start;
  const end = cycles[0].start;
  const result = await client.listAll('cycles', { start, end });
  expect(result.pages).toBe(3);
  expect(result.truncated).toBe(false);
  expect(result.records.map((r) => r.id)).toEqual(cycles.map((r) => r.id));
  expect(result.records[0].score).not.toHaveProperty('future_metric');
  expect(getAccessToken).toHaveBeenCalledTimes(3);
  for (const [i, [url, init]] of upstream.mock.calls.entries()) {
    const request = new Request(url, init);
    expect(request.method).toBe('GET');
    expect(request.redirect).toBe('manual');
    const parsed = new URL(request.url);
    expect(parsed.origin + parsed.pathname).toBe(
      'https://api.prod.whoop.com/developer/v2/cycle',
    );
    expect(Object.fromEntries(parsed.searchParams)).toEqual({
      start,
      end,
      limit: '25',
      ...(i && { nextToken: cursors[i - 1] }),
    });
  }
});

test('record limit slices a page and page cap bounds even repeated cursors', async () => {
  upstream.mockImplementation(async () =>
    Response.json({ records: cycles, next_token: cursors[0] }),
  );
  const partial = await client.listAll('cycles', { maxRecords: 4 });
  expect(partial.records).toHaveLength(4);
  expect(partial.pages).toBe(2);
  expect(partial.truncated).toBe(true);
  const capped = await client.listAll('cycles', { maxPages: 999 });
  expect(capped.pages).toBe(80);
  expect(capped.truncated).toBe(true);
});

test('429 waits in seconds, caps at 60 s, then tracks the new remaining budget', async () => {
  vi.useFakeTimers();
  for (const reset of ['3', '120']) {
    upstream.mockResolvedValueOnce(
      new Response(null, {
        status: 429,
        headers: { 'X-RateLimit-Reset': reset, 'X-RateLimit-Remaining': '0' },
      }),
    );
  }
  upstream.mockResolvedValueOnce(
    Response.json(profile, { headers: { 'X-RateLimit-Remaining': '97' } }),
  );
  const pending = client.getProfile();
  await vi.advanceTimersByTimeAsync(2999);
  expect(upstream).toHaveBeenCalledTimes(1);
  expect(client.remaining).toBe(0);
  await vi.advanceTimersByTimeAsync(60000);
  expect(upstream).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect((await pending).firstStatus).toBe(429);
  expect(client.remaining).toBe(97);
});

test('429 cannot retry more than twice', async () => {
  upstream.mockImplementation(
    async () =>
      new Response(null, {
        status: 429,
        headers: { 'X-RateLimit-Reset': '0' },
      }),
  );
  await expect(client.getProfile()).rejects.toMatchObject({ status: 429 });
  expect(upstream).toHaveBeenCalledTimes(3);
});

test('401 forces one refresh, retries with the new credential and preserves first status', async () => {
  upstream
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(Response.json(profile));
  expect((await client.getProfile()).firstStatus).toBe(401);
  expect(getAccessToken.mock.calls).toEqual([[false], [true]]);
  expect(upstream.mock.calls[1][1]?.headers).toEqual({
    Authorization: 'Bearer ' + grant(1).access_token,
  });
});

test('repeat 401 fails with a typed error and an invalid success body fails closed', async () => {
  upstream.mockImplementation(async () => new Response(null, { status: 401 }));
  await expect(client.getProfile()).rejects.toBeInstanceOf(WhoopDataError);
  expect(getAccessToken.mock.calls).toEqual([[false], [true]]);
  upstream.mockResolvedValueOnce(Response.json(profile));
  await expect(client.getCycle(cycles[0].id)).rejects.toBeInstanceOf(
    WhoopDataError,
  );
});

test('the default record cap is also a hard upper bound', async () => {
  upstream.mockImplementation(async () =>
    Response.json({
      records: Array(25).fill(cycles[0]),
      next_token: cursors[0],
    }),
  );
  for (const maxRecords of [undefined, 3000]) {
    const result = await client.listAll('cycles', { maxRecords });
    expect(result.records).toHaveLength(2000);
    expect(result.truncated).toBe(true);
  }
});

test('a single 429 retries the same page without inflating the page count', async () => {
  upstream
    .mockResolvedValueOnce(
      new Response(null, {
        status: 429,
        headers: { 'X-RateLimit-Reset': '0' },
      }),
    )
    .mockResolvedValueOnce(Response.json({ records: cycles }));
  const result = await client.listAll('cycles');
  expect(result).toMatchObject({
    firstStatus: 429,
    pages: 1,
    truncated: false,
  });
  expect(upstream.mock.calls[1][0]).toBe(upstream.mock.calls[0][0]);
  expect(getAccessToken).toHaveBeenCalledTimes(2);
});
