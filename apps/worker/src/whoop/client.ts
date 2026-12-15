import { z } from 'zod';
import type { TokenStore } from '../token-store.js';
import {
  body,
  collections,
  cycle,
  profile,
  type Collection,
  type RecordFor,
} from './models.js';

const base = 'https://api.prod.whoop.com/developer/v2';
const paths = {
  cycles: '/cycle',
  recovery: '/recovery',
  sleep: '/activity/sleep',
  workouts: '/activity/workout',
};

export const maxRecords = 2000;
export const maxPages = 80;
export interface ListOptions {
  start?: string;
  end?: string;
  maxRecords?: number;
  maxPages?: number;
  nextToken?: string;
}

function cap(value: number, maximum: number) {
  if (!Number.isSafeInteger(value) || value < 1)
    throw new RangeError('Invalid limit');
  return Math.min(value, maximum);
}

function header(response: Response, name: string) {
  const value = response.headers.get('X-RateLimit-' + name);
  return value && /^\d+$/.test(value) ? Number(value) : null;
}

export class WhoopDataError extends Error {
  constructor(
    readonly status: number,
    readonly firstStatus: number,
    readonly invalidFields?: string[],
  ) {
    super('WHOOP data request failed');
    this.name = 'WhoopDataError';
  }
}

export class WhoopClient {
  remaining: number | null = null;

  constructor(private readonly store: Pick<TokenStore, 'getAccessToken'>) {}

  private async get<T>(path: string, schema: z.ZodType<T>) {
    let firstStatus: number | undefined;
    let refreshed = false;
    let force = false;
    let retries = 0;
    for (;;) {
      const token = await this.store.getAccessToken(force);
      force = false;
      const response = await fetch(base + path, {
        method: 'GET',
        redirect: 'manual',
        headers: { Authorization: 'Bearer ' + token },
      });
      firstStatus ??= response.status;
      this.remaining = header(response, 'Remaining');
      if (response.ok) {
        const result = schema.safeParse(
          await response.json().catch(() => null),
        );
        if (!result.success) {
          // Keep only schema field names, never input values or validation messages.
          const fields = result.error.issues.flatMap((issue) =>
            issue.path.filter((key): key is string => typeof key === 'string'),
          );
          throw new WhoopDataError(response.status, firstStatus, [
            ...new Set(fields),
          ]);
        }
        return { firstStatus, data: result.data };
      }
      await response.body?.cancel();
      if (response.status === 401 && !refreshed) {
        refreshed = true;
        force = true;
      } else if (response.status === 429 && retries < 2) {
        retries++;
        const seconds = Math.min(header(response, 'Reset') ?? 1, 60);
        await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
      } else {
        throw new WhoopDataError(response.status, firstStatus);
      }
    }
  }

  getProfile() {
    return this.get('/user/profile/basic', profile);
  }

  getBodyMeasurement() {
    return this.get('/user/measurement/body', body);
  }

  getCycle(id: number) {
    if (!Number.isSafeInteger(id)) throw new RangeError('Invalid cycle ID');
    return this.get('/cycle/' + id, cycle);
  }

  async listAll<K extends Collection>(resource: K, options: ListOptions = {}) {
    const limit = cap(options.maxRecords ?? maxRecords, maxRecords);
    const pageLimit = cap(options.maxPages ?? maxPages, maxPages);
    const query = new URLSearchParams({ limit: '25' });
    if (options.start) query.set('start', options.start);
    if (options.end) query.set('end', options.end);
    const schema = z.object({
      records: z.array(collections[resource]).max(25),
      next_token: z.string().nullish(),
    });
    const records: RecordFor<K>[] = [];
    let nextToken = options.nextToken;
    let firstStatus: number | undefined;
    let pages = 0;
    let truncated: boolean;
    do {
      if (nextToken) query.set('nextToken', nextToken);
      const page = await this.get(paths[resource] + '?' + query, schema);
      firstStatus ??= page.firstStatus;
      pages++;
      const room = limit - records.length;
      records.push(...page.data.records.slice(0, room));
      truncated = page.data.records.length > room;
      nextToken = page.data.next_token || undefined;
    } while (nextToken && pages < pageLimit && records.length < limit);
    return {
      firstStatus,
      records,
      pages,
      nextToken,
      truncated: truncated || !!nextToken,
    };
  }
}
