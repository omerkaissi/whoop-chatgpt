import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'agents/mcp/server';
import { z } from 'zod';
import { owner, type Env } from '../env.js';
import { Reads, recent, ToolError, type Range } from './data.js';
import {
  daily,
  dailyRow,
  workoutRow,
  sleepRow,
  bodyRow,
  coverageRow,
  workoutDetail,
  sleepDetail,
} from './rows.js';

const instructions =
  "Read-only access to Omer's WHOOP data via the official WHOOP API. Use get_daily_summary for recovery, strain, sleep and steps by day; list_workouts and list_sleeps for detail. Values are WHOOP's own; null means WHOOP has no value. Not available: Journal, Stress Monitor, VO2 max, Healthspan, continuous heart rate.";
const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};
const dates = z.strictObject({
  start_date: z.iso
    .date()
    .describe('First UTC start date, inclusive (YYYY-MM-DD).'),
  end_date: z.iso
    .date()
    .describe('Last UTC start date, inclusive. Maximum 400 days.'),
});
const empty = z.strictObject({});
function output<T extends z.ZodObject>(row: T) {
  return z.object({
    range: dates.nullable(),
    records: z.array(row),
    truncated: z.boolean(),
    units_note: z.string(),
  });
}

const sleepUnits =
  'Durations in minutes, respiratory rate in breaths/min, sleep metrics in percent. Sleep need sums all four signed components.';
const limits =
  'WHOOP API does not provide Journal, Stress Monitor, VO2 max, Healthspan or continuous heart rate.';

function result(
  range: Range | null,
  records: unknown[],
  truncated: boolean,
  units_note: string,
) {
  return { range, records, truncated, units_note };
}

async function call(
  tool: string,
  work: () => Promise<ReturnType<typeof result>>,
): Promise<CallToolResult> {
  const start = Date.now();
  let ok = false,
    records = 0;
  try {
    const data = await work();
    records = data.records.length;
    ok = true;
    const text =
      `${records} record${records === 1 ? '' : 's'}${data.truncated ? ' (truncated)' : ''}.` +
      (tool === 'get_data_coverage' ? ' ' + limits : '');
    return { structuredContent: data, content: [{ type: 'text', text }] };
  } catch (error) {
    const text =
      error instanceof ToolError
        ? error.message
        : 'WHOOP read failed. Try again later.';
    return { isError: true, content: [{ type: 'text', text }] };
  } finally {
    console.log(
      JSON.stringify({
        event: 'mcp',
        tool,
        ok,
        ms: Date.now() - start,
        records,
      }),
    );
  }
}

function server(reads: Reads) {
  const mcp = new McpServer(
    { name: 'whoop-chatgpt', version: '1.0.0' },
    { instructions },
  );
  mcp.registerTool(
    'get_daily_summary',
    {
      description:
        'Get one row per WHOOP cycle by UTC start date, with recovery, main sleep and a separate nap count.',
      annotations,
      inputSchema: dates,
      outputSchema: output(dailyRow),
    },
    (range) =>
      call('get_daily_summary', async () => {
        const data = await reads.summary(range, true);
        return result(
          range,
          daily(data.cycles, data.recovery, data.sleep),
          data.truncated,
          'Heart rates in bpm, energy in kJ, HRV in ms, skin temperature in °C. ' +
            sleepUnits,
        );
      }),
  );
  mcp.registerTool(
    'list_workouts',
    {
      description:
        'List workouts by UTC start date, optionally matching the sport name.',
      annotations,
      inputSchema: dates.extend({
        sport_name: z.string().trim().min(1).optional(),
      }),
      outputSchema: output(workoutRow),
    },
    ({ sport_name, ...range }) =>
      call('list_workouts', async () => {
        const data = await reads.list('workouts', range);
        const matches = data.records.filter(
          (w) =>
            !sport_name ||
            w.sport_name?.toLowerCase() === sport_name.toLowerCase(),
        );
        return result(
          range,
          matches.map(workoutDetail),
          data.truncated,
          'Heart rates in bpm, energy in kJ, distances in metres and zones in minutes.',
        );
      }),
  );
  mcp.registerTool(
    'list_sleeps',
    {
      description:
        'List sleep stages, sleep need and scores by UTC start date. Naps are excluded by default.',
      annotations,
      inputSchema: dates.extend({ include_naps: z.boolean().optional() }),
      outputSchema: output(sleepRow),
    },
    ({ include_naps, ...range }) =>
      call('list_sleeps', async () => {
        const data = await reads.list('sleep', range);
        return result(
          range,
          data.records.filter((s) => include_naps || !s.nap).map(sleepDetail),
          data.truncated,
          sleepUnits,
        );
      }),
  );
  mcp.registerTool(
    'get_body_measurements',
    {
      description:
        'Read current height, weight and maximum heart rate. No historical range.',
      annotations,
      inputSchema: empty,
      outputSchema: output(bodyRow),
    },
    () =>
      call('get_body_measurements', async () =>
        result(
          null,
          [await reads.body()],
          false,
          'Height in metres, weight in kg and maximum heart rate in bpm.',
        ),
      ),
  );
  mcp.registerTool(
    'get_data_coverage',
    {
      description:
        'Check record counts and date bounds over 30 UTC days including today, plus API limitations.',
      annotations,
      inputSchema: empty,
      outputSchema: output(coverageRow),
    },
    () =>
      call('get_data_coverage', async () => {
        const range = recent();
        const data = await reads.coverage(range);
        return result(
          range,
          data.records,
          data.truncated,
          'UTC start dates. Recovery dates use matched sleeps. Body and profile have no history. ' +
            limits,
        );
      }),
  );
  return mcp;
}

export async function serve(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  binding: string,
) {
  const handle = createMcpHandler(
    () => server(new Reads(owner(env), binding)),
    { allowedOriginHostnames: ['chatgpt.com', new URL(request.url).hostname] },
  );
  const response = await handle(request, env, ctx);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
