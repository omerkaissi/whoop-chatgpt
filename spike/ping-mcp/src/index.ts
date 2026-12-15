import { McpServer } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'agents/mcp/server';

function createServer(): McpServer {
  const server = new McpServer({
    name: 'whoop-chatgpt-ping',
    version: '0.0.1',
  });

  server.registerTool(
    'ping',
    {
      title: 'Ping',
      description:
        'Health check for the WHOOP integration test server. Returns a fixed status and the server time. Contains no personal data.',
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async () => ({
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            status: 'ok',
            server: 'whoop-chatgpt-ping',
            time: new Date().toISOString(),
          }),
        },
      ],
    }),
  );

  return server;
}

const mcpHandler = createMcpHandler(createServer, { route: '/mcp' });

export default {
  fetch(request, env, ctx) {
    if (new URL(request.url).pathname !== '/mcp') {
      return new Response('Not found', { status: 404 });
    }

    return mcpHandler(request, env, ctx);
  },
} satisfies ExportedHandler;
