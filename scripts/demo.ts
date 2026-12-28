import { daily, utcDate } from '../apps/worker/src/mcp/rows.ts';
import { cycle, recovery, sleep } from '../apps/worker/src/whoop/models.ts';
import sample from '../test/fixtures/whoop/resources.json' with { type: 'json' };

export function demo() {
  if (!sample._synthetic) throw new Error('Expected synthetic WHOOP data.');

  const rows = daily(
    cycle.array().parse(sample.cycles),
    [recovery.parse(sample.recovery)],
    [sleep.parse(sample.sleep)],
  );
  const start = utcDate(sample.sleep.start);
  const end = utcDate(sample.sleep.end);

  return [
    'Synthetic WHOOP data (UTC)',
    `Sleep began on ${start}. The cycle ID links it to recovery on ${end}.`,
    '',
    'Date       | Time in bed | Recovery    | Steps',
    ...rows
      .filter(({ date }) => date === start || date === end)
      .map(({ date, time_in_bed_min, recovery_score_pct, step_count }) => {
        const time =
          time_in_bed_min === null
            ? 'unavailable'
            : `${time_in_bed_min / 60} hours`;
        const score =
          recovery_score_pct === null
            ? 'unavailable'
            : `${recovery_score_pct}%`;
        const steps = step_count?.toLocaleString('en-US') ?? 'unavailable';
        return `${date} | ${time.padEnd(11)} | ${score.padEnd(11)} | ${steps}`;
      }),
  ].join('\n');
}

if (import.meta.main) console.log(demo());
