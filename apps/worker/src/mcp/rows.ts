import { z } from 'zod';
import type { Cycle, Workout, Sleep, Recovery } from '../whoop/models.js';

const number = z.number().nullable();
const state = z.string().nullable();
const interval = {
  start: z.string(),
  end: z.string().nullable(),
  timezone_offset: z.string().nullable(),
  score_state: state,
};
const exertion = {
  strain: number,
  kilojoule: number,
  avg_hr_bpm: number,
  max_hr_bpm: number,
};
const stages = {
  sleep_performance_pct: number,
  sleep_efficiency_pct: number,
  sleep_consistency_pct: number,
  respiratory_rate: number,
  time_in_bed_min: number,
  light_min: number,
  sws_min: number,
  rem_min: number,
  awake_min: number,
  disturbances: number,
  sleep_need_min: number,
};

export const dailyRow = z.object({
  date: z.iso.date(),
  timezone_offset: z.string().nullable(),
  score_state: state,
  recovery_score_state: state,
  sleep_score_state: state,
  ...exertion,
  step_count: number,
  recovery_score_pct: number,
  resting_hr_bpm: number,
  hrv_rmssd_ms: number,
  spo2_pct: number,
  skin_temp_c: number,
  ...stages,
  naps: z.int(),
});
export const workoutRow = z.object({
  ...interval,
  sport_name: z.string().nullable(),
  ...exertion,
  distance_m: number,
  altitude_gain_m: number,
  zone_durations_min: z
    .object({
      zero: number,
      one: number,
      two: number,
      three: number,
      four: number,
      five: number,
    })
    .nullable(),
});
export const sleepRow = z.object({
  ...interval,
  nap: z.boolean(),
  ...stages,
  no_data_min: number,
  sleep_cycles: number,
  baseline_min: number,
  need_from_sleep_debt_min: number,
  need_from_recent_strain_min: number,
  need_from_recent_nap_min: number,
});
export const bodyRow = z.object({
  height_m: number,
  weight_kg: number,
  max_hr_bpm: number,
});
export const coverageRow = z.object({
  resource: z.string(),
  earliest: z.iso.date().nullable(),
  latest: z.iso.date().nullable(),
  count: z.int().nullable(),
});

function minutes(ms?: number | null) {
  return ms == null ? null : ms / 60000;
}
function effort(score: Cycle['score']) {
  return {
    strain: score?.strain ?? null,
    kilojoule: score?.kilojoule ?? null,
    avg_hr_bpm: score?.average_heart_rate ?? null,
    max_hr_bpm: score?.max_heart_rate ?? null,
  };
}
function sleepMetrics(score: Sleep['score']) {
  const stage = score?.stage_summary;
  const need = score?.sleep_needed;
  const parts = [
    need?.baseline_milli,
    need?.need_from_sleep_debt_milli,
    need?.need_from_recent_strain_milli,
    need?.need_from_recent_nap_milli,
  ];
  return {
    sleep_performance_pct: score?.sleep_performance_percentage ?? null,
    sleep_efficiency_pct: score?.sleep_efficiency_percentage ?? null,
    sleep_consistency_pct: score?.sleep_consistency_percentage ?? null,
    respiratory_rate: score?.respiratory_rate ?? null,
    time_in_bed_min: minutes(stage?.total_in_bed_time_milli),
    light_min: minutes(stage?.total_light_sleep_time_milli),
    sws_min: minutes(stage?.total_slow_wave_sleep_time_milli),
    rem_min: minutes(stage?.total_rem_sleep_time_milli),
    awake_min: minutes(stage?.total_awake_time_milli),
    disturbances: stage?.disturbance_count ?? null,
    sleep_need_min: parts.every((n) => n != null)
      ? minutes(parts.reduce((sum, n) => sum + n, 0))
      : null,
  };
}
export function sleepDetail({
  start,
  end,
  timezone_offset,
  nap,
  score_state,
  score,
}: Sleep) {
  const need = score?.sleep_needed;
  return {
    start,
    end: end ?? null,
    timezone_offset: timezone_offset ?? null,
    nap,
    score_state: score_state ?? null,
    ...sleepMetrics(score),
    no_data_min: minutes(score?.stage_summary?.total_no_data_time_milli),
    sleep_cycles: score?.stage_summary?.sleep_cycle_count ?? null,
    baseline_min: minutes(need?.baseline_milli),
    need_from_sleep_debt_min: minutes(need?.need_from_sleep_debt_milli),
    need_from_recent_strain_min: minutes(need?.need_from_recent_strain_milli),
    need_from_recent_nap_min: minutes(need?.need_from_recent_nap_milli),
  };
}
export function workoutDetail({
  start,
  end,
  timezone_offset,
  sport_name,
  score_state,
  score,
}: Workout) {
  const zones = score?.zone_durations;
  return {
    start,
    end: end ?? null,
    timezone_offset: timezone_offset ?? null,
    sport_name: sport_name ?? null,
    score_state: score_state ?? null,
    ...effort(score),
    distance_m: score?.distance_meter ?? null,
    altitude_gain_m: score?.altitude_gain_meter ?? null,
    zone_durations_min: zones
      ? {
          zero: minutes(zones.zone_zero_milli),
          one: minutes(zones.zone_one_milli),
          two: minutes(zones.zone_two_milli),
          three: minutes(zones.zone_three_milli),
          four: minutes(zones.zone_four_milli),
          five: minutes(zones.zone_five_milli),
        }
      : null,
  };
}

export function utcDate(timestamp: string | number) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export function daily(
  cycles: Cycle[],
  recoveries: Recovery[],
  sleeps: Sleep[],
) {
  const byCycle = new Map(recoveries.map((r) => [r.cycle_id, r]));
  const main = new Map<number, Sleep>();
  const naps = new Map<number, number>();
  for (const s of sleeps) {
    if (s.nap) naps.set(s.cycle_id, (naps.get(s.cycle_id) ?? 0) + 1);
    else if (
      !main.has(s.cycle_id) ||
      byCycle.get(s.cycle_id)?.sleep_id === s.id
    )
      main.set(s.cycle_id, s);
  }
  return cycles.map((c) => {
    const recovery = byCycle.get(c.id);
    const r = recovery?.score;
    const sleep = main.get(c.id);
    return {
      date: utcDate(c.start),
      timezone_offset: c.timezone_offset ?? null,
      score_state: c.score_state ?? null,
      recovery_score_state: recovery?.score_state ?? null,
      sleep_score_state: sleep?.score_state ?? null,
      ...effort(c.score),
      step_count: c.step_count ?? null,
      recovery_score_pct: r?.recovery_score ?? null,
      resting_hr_bpm: r?.resting_heart_rate ?? null,
      hrv_rmssd_ms: r?.hrv_rmssd_milli ?? null,
      spo2_pct: r?.spo2_percentage ?? null,
      skin_temp_c: r?.skin_temp_celsius ?? null,
      ...sleepMetrics(sleep?.score),
      naps: naps.get(c.id) ?? 0,
    };
  });
}
