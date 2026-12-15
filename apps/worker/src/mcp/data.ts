import type { TokenStore } from '../token-store.js';
import { maxPages, maxRecords, type ListOptions } from '../whoop/client.js';
import type { Collection, RecordFor } from '../whoop/models.js';
import { utcDate } from './rows.js';

export type Range = { start_date: string; end_date: string };
const day = 86400000;
export class ToolError extends Error {}

export function recent(): Range {
  const now = Date.now();
  return {
    start_date: utcDate(now - 29 * day),
    end_date: utcDate(now),
  };
}

function windowFor({ start_date, end_date }: Range, adjacent: boolean) {
  const start = Date.parse(start_date);
  const end = Date.parse(end_date) + day;
  if (end <= start)
    throw new ToolError('end_date must be on or after start_date.');
  if (end - start > 400 * day)
    throw new ToolError(
      'Maximum 400 days inclusive. Split the range into smaller calls.',
    );
  return {
    start: new Date(adjacent ? start - day : start).toISOString(),
    end: new Date(adjacent ? end + day : end).toISOString(),
  };
}

export class Reads {
  constructor(
    private store: DurableObjectStub<TokenStore>,
    private binding: string,
  ) {}
  private async batch(resource: Collection | 'body', options: ListOptions) {
    const result = await this.store.readMcp(this.binding, resource, options);
    if (result.failed === 'link')
      throw new ToolError(
        'WHOOP refresh failed. Omer, re-run the WHOOP connect link in docs/RUNBOOK.md.',
      );
    if (result.failed)
      throw new ToolError(
        'WHOOP could not complete this read. Try again later.',
      );
    return result;
  }
  async body() {
    const { body } = await this.batch('body', {});
    if (!body) throw new Error();
    return {
      height_m: body.height_meter ?? null,
      weight_kg: body.weight_kilogram ?? null,
      max_hr_bpm: body.max_heart_rate ?? null,
    };
  }
  async list<K extends Collection>(
    resource: K,
    range: Range,
    adjacent = false,
  ) {
    const window = windowFor(range, adjacent);
    const records: RecordFor<K>[] = [];
    let pages = 0;
    let nextToken: string | undefined;
    for (;;) {
      const { page } = await this.batch(resource, {
        ...window,
        nextToken,
        maxPages: maxPages - pages,
        maxRecords: maxRecords - records.length,
      });
      if (!page) throw new Error();
      // RPC serializes all four collection types as a union. The requested key selects the validator.
      records.push(...(page.records as RecordFor<K>[]));
      pages += page.pages;
      nextToken = page.nextToken;
      if (!nextToken || pages >= maxPages || records.length >= maxRecords)
        return { records, truncated: page.truncated };
    }
  }

  // Overnight main sleep and later naps can start outside the cycle start dates.
  // Only cycle-ID matches contribute. Coverage uses exact bounds for every resource.
  async summary(range: Range, adjacent = false) {
    const [cycles, recovery, sleep] = await Promise.all([
      this.list('cycles', range),
      this.list('recovery', range, adjacent),
      this.list('sleep', range, adjacent),
    ]);
    return {
      cycles: cycles.records,
      recovery: recovery.records,
      sleep: sleep.records,
      truncated: cycles.truncated || recovery.truncated || sleep.truncated,
    };
  }

  async coverage(range: Range) {
    const [summary, workouts] = await Promise.all([
      this.summary(range),
      this.list('workouts', range),
    ]);
    const starts = new Map(summary.sleep.map((s) => [s.id, s.start]));
    function bounds(resource: Collection, values: (string | undefined)[]) {
      const dates = values
        .filter((v) => v !== undefined)
        .map(utcDate)
        .sort();
      return {
        resource,
        earliest: dates.at(0) ?? null,
        latest: dates.at(-1) ?? null,
        count: values.length,
      };
    }
    return {
      records: [
        bounds(
          'cycles',
          summary.cycles.map((c) => c.start),
        ),
        bounds(
          'recovery',
          summary.recovery.map((r) => starts.get(r.sleep_id)),
        ),
        bounds(
          'sleep',
          summary.sleep.map((s) => s.start),
        ),
        bounds(
          'workouts',
          workouts.records.map((w) => w.start),
        ),
        ...['body', 'profile'].map((resource) => ({
          resource,
          earliest: null,
          latest: null,
          count: null,
        })),
      ],
      truncated: summary.truncated || workouts.truncated,
    };
  }
}
