import { expect, test } from 'vitest';
import { daily } from '../apps/worker/src/mcp/rows.js';
import { cycle, recovery, sleep } from '../apps/worker/src/whoop/models.js';
import { demo } from '../scripts/demo.js';
import sample from './fixtures/whoop/resources.json' with { type: 'json' };

test('matches the overnight sleep to the morning cycle even with older cycles first', () => {
  const rows = daily(
    cycle.array().parse(sample.cycles).reverse(),
    [recovery.parse(sample.recovery)],
    [sleep.parse(sample.sleep)],
  );

  expect(sample.sleep.start).toBe('2025-01-02T20:00:00Z');
  expect(sample.sleep.end).toBe('2025-01-03T01:00:00Z');
  expect(rows.find((row) => row.date === '2025-01-03')).toMatchObject({
    time_in_bed_min: 300,
    recovery_score_pct: 83,
    step_count: 8500,
  });
  expect(rows.find((row) => row.date === '2025-01-02')).toMatchObject({
    time_in_bed_min: null,
    recovery_score_pct: null,
    step_count: null,
  });
});

test('shows only the two sample days and labels missing values as unavailable', () => {
  const output = demo();
  expect(output).toContain('Synthetic WHOOP data');
  const table = output
    .split('\n')
    .filter((line) => line.includes('|'))
    .map((line) => line.split('|').map((cell) => cell.trim()));

  expect(table).toEqual([
    ['Date', 'Time in bed', 'Recovery', 'Steps'],
    ['2025-01-03', '5 hours', '83%', '8,500'],
    ['2025-01-02', 'unavailable', 'unavailable', 'unavailable'],
  ]);
});
