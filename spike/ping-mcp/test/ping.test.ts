import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { expect, test } from 'vitest';
import worker from '../src/index.js';

const executionContext = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
} as unknown as ExecutionContext;

test('lists exactly one read-only ping tool and returns status ok', async () => {
  const client = new Client({ name: 'ping-test', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(
    new URL('http://localhost/mcp'),
    {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        request.headers.set('host', new URL(request.url).host);
        return worker.fetch(request as never, {}, executionContext);
      },
    },
  );

  await client.connect(transport);

  const { tools } = await client.listTools();
  expect(tools).toHaveLength(1);
  expect(tools[0]).toMatchObject({
    name: 'ping',
    title: 'Ping',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
  });
  expect(tools[0]?.inputSchema).toEqual({
    type: 'object',
    properties: {},
  });

  const result = await client.callTool({ name: 'ping', arguments: {} });
  expect(result.isError).not.toBe(true);
  const text = result.content.find((item) => item.type === 'text');
  expect(text?.type).toBe('text');
  if (text?.type !== 'text') {
    throw new Error('ping did not return text content');
  }

  expect(JSON.parse(text.text)).toMatchObject({
    status: 'ok',
    server: 'whoop-chatgpt-ping',
  });
  expect(JSON.parse(text.text).time).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);

  await client.close();
});

test('returns 404 for the root path', async () => {
  const response = await worker.fetch(
    new Request('https://localhost/') as never,
    {},
    executionContext,
  );

  expect(response.status).toBe(404);
});
