import { z } from 'zod';

// https://developer.whoop.com/api/ — strip unknown keys at every level.
const timestamp = z.iso.datetime({ offset: true });
const metadata = {
  user_id: z.int(),
  created_at: timestamp,
  updated_at: timestamp,
  score_state: z.enum(['SCORED', 'PENDING_SCORE', 'UNSCORABLE']),
};
const interval = {
  ...metadata,
  start: timestamp,
  end: timestamp,
  timezone_offset: z.string(),
};
const activity = {
  ...interval,
  id: z.string(),
  v1_id: z.int().nullish(),
};
const exertion = {
  strain: z.number(),
  kilojoule: z.number(),
  average_heart_rate: z.int(),
  max_heart_rate: z.int(),
};

export const profile = z.object({
  user_id: z.int(),
  email: z.string(),
  first_name: z.string(),
  last_name: z.string(),
});

export const body = z.object({
  height_meter: z.number(),
  weight_kilogram: z.number(),
  max_heart_rate: z.int(),
});

export const cycle = z.object({
  ...interval,
  id: z.int(),
  end: timestamp.nullish(),
  step_count: z.int32().nullish(),
  score: z.object(exertion).nullish(),
});

export const recovery = z.object({
  ...metadata,
  cycle_id: z.int(),
  sleep_id: z.string(),
  score: z
    .object({
      user_calibrating: z.boolean(),
      recovery_score: z.number(),
      resting_heart_rate: z.number(),
      hrv_rmssd_milli: z.number(),
      spo2_percentage: z.number().nullish(),
      skin_temp_celsius: z.number().nullish(),
    })
    .nullish(),
});

export const sleep = z.object({
  ...activity,
  cycle_id: z.int(),
  nap: z.boolean(),
  score: z
    .object({
      stage_summary: z.object({
        total_in_bed_time_milli: z.int(),
        total_awake_time_milli: z.int(),
        total_no_data_time_milli: z.int(),
        total_light_sleep_time_milli: z.int(),
        total_slow_wave_sleep_time_milli: z.int(),
        total_rem_sleep_time_milli: z.int(),
        sleep_cycle_count: z.int(),
        disturbance_count: z.int(),
      }),
      sleep_needed: z.object({
        baseline_milli: z.int(),
        need_from_sleep_debt_milli: z.int(),
        need_from_recent_strain_milli: z.int(),
        need_from_recent_nap_milli: z.int(),
      }),
      respiratory_rate: z.number().nullish(),
      sleep_performance_percentage: z.number().nullish(),
      sleep_consistency_percentage: z.number().nullish(),
      sleep_efficiency_percentage: z.number().nullish(),
    })
    .nullish(),
});

export const workout = z.object({
  ...activity,
  sport_id: z.int().nullish(),
  sport_name: z.string(),
  score: z
    .object({
      ...exertion,
      percent_recorded: z.number(),
      distance_meter: z.number().nullish(),
      altitude_gain_meter: z.number().nullish(),
      altitude_change_meter: z.number().nullish(),
      zone_durations: z.object({
        zone_zero_milli: z.int(),
        zone_one_milli: z.int(),
        zone_two_milli: z.int(),
        zone_three_milli: z.int(),
        zone_four_milli: z.int(),
        zone_five_milli: z.int(),
      }),
    })
    .nullish(),
});

export const collections = {
  cycles: cycle,
  recovery,
  sleep,
  workouts: workout,
};
export type Collection = keyof typeof collections;
export type RecordFor<K extends Collection> = z.infer<(typeof collections)[K]>;
export type Profile = z.infer<typeof profile>;
export type BodyMeasurement = z.infer<typeof body>;
export type Cycle = RecordFor<'cycles'>;
export type Recovery = RecordFor<'recovery'>;
export type Sleep = RecordFor<'sleep'>;
export type Workout = RecordFor<'workouts'>;
