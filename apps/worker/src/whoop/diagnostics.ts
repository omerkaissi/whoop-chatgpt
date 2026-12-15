import type { TokenStore } from '../token-store.js';
import { maxPages, maxRecords, WhoopClient, WhoopDataError } from './client.js';
import type { Collection } from './models.js';

type Window = { start?: string; end: string };
type SleepStarts = Map<string, string>;

function summary() {
  return {
    http_status: 0,
    records_returned: 0,
    pages: 0,
    earliest_start: null as string | null,
    latest_start: null as string | null,
    score_state_counts: { SCORED: 0, PENDING_SCORE: 0, UNSCORABLE: 0 },
  };
}

function includeStart(stats: ReturnType<typeof summary>, start: string) {
  const time = Date.parse(start);
  if (!stats.earliest_start || time < Date.parse(stats.earliest_start))
    stats.earliest_start = start;
  if (!stats.latest_start || time > Date.parse(stats.latest_start))
    stats.latest_start = start;
}

// Errors crossing the RPC boundary can be logged by the runtime.
export function diagnosticFailure(error: unknown) {
  return {
    failed: true as const,
    http_status: error instanceof WhoopDataError ? error.firstStatus : null,
    failed_status: error instanceof WhoopDataError ? error.status : null,
    invalid_fields:
      error instanceof WhoopDataError ? error.invalidFields : undefined,
  };
}

export async function singletonDiagnostics(
  client: WhoopClient,
  resource: 'profile' | 'body',
) {
  const result = await (resource === 'profile'
    ? client.getProfile()
    : client.getBodyMeasurement());
  return {
    ...summary(),
    http_status: result.firstStatus,
    records_returned: 1,
    pages: 1,
    fields_present: Object.keys(result.data).sort(),
  };
}

// Only this internal RPC state holds page cursors and the sleep join keys.
export interface Scan {
  resource: Collection;
  window: Window;
  nextToken?: string;
  starts?: SleepStarts;
  stats: ReturnType<typeof summary> & {
    truncated: boolean;
    step_count_present?: number;
    step_count_null?: number;
    step_count_absent?: number;
    detail_http_status?: number;
    unmatched_starts?: number;
  };
}

export async function scanBatch(client: WhoopClient, scan: Scan) {
  const { resource, stats, starts } = scan;
  // Bound outbound calls per Durable Object invocation, including retries.
  const page = await client.listAll(resource, {
    ...scan.window,
    nextToken: scan.nextToken,
    maxPages: Math.min(10, maxPages - stats.pages),
    maxRecords: maxRecords - stats.records_returned,
  });
  if (stats.pages === 0) stats.http_status = page.firstStatus;
  stats.pages += page.pages;
  stats.records_returned += page.records.length;
  stats.truncated = page.truncated;

  for (const record of page.records) {
    if (record.score_state) stats.score_state_counts[record.score_state]++;
    if ('sleep_id' in record) {
      // WHOOP orders recoveries by the associated sleep, not by created_at.
      const start = starts?.get(record.sleep_id);
      if (start) includeStart(stats, start);
      else stats.unmatched_starts!++;
      continue;
    }
    includeStart(stats, record.start);
    if ('nap' in record) starts?.set(record.id, record.start);
    else if (typeof record.id === 'number') {
      stats.detail_http_status ??= (
        await client.getCycle(record.id)
      ).firstStatus;
      if (!('step_count' in record) || record.step_count === undefined)
        stats.step_count_absent!++;
      else if (record.step_count === null) stats.step_count_null!++;
      else stats.step_count_present!++;
    }
  }
  scan.nextToken = page.nextToken;
  return scan;
}

export async function diagnostics(
  store: Pick<
    DurableObjectStub<TokenStore>,
    'scanBatch' | 'singletonDiagnostics'
  >,
  range: '30d' | '180d' | 'all',
) {
  const now = Date.now();
  const window: Window = { end: new Date(now).toISOString() };
  if (range !== 'all') {
    const days = range === '30d' ? 30 : 180;
    window.start = new Date(now - days * 86_400_000).toISOString();
  }

  async function collect(resource: Collection, starts?: SleepStarts) {
    let scan: Scan = {
      resource,
      window,
      starts,
      stats: {
        ...summary(),
        truncated: false,
        ...(resource === 'cycles' && {
          step_count_present: 0,
          step_count_null: 0,
          step_count_absent: 0,
        }),
        ...(resource === 'recovery' && { unmatched_starts: 0 }),
      },
    };
    do {
      const batch = await store.scanBatch(scan);
      if ('failed' in batch) return { stats: batch, starts: undefined };
      scan = batch;
    } while (
      scan.nextToken &&
      scan.stats.pages < maxPages &&
      scan.stats.records_returned < maxRecords
    );
    return scan;
  }

  const [profile, body, cycles, sleep, workouts] = await Promise.all([
    store.singletonDiagnostics('profile'),
    store.singletonDiagnostics('body'),
    collect('cycles'),
    collect('sleep', new Map()),
    collect('workouts'),
  ]);
  const recovery = await collect('recovery', sleep.starts);
  return {
    profile,
    body,
    cycles: cycles.stats,
    recovery: recovery.stats,
    sleep: sleep.stats,
    workouts: workouts.stats,
  };
}
