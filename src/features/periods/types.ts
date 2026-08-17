export type SchedulingPeriodStatus =
  | "OPEN"
  | "REGISTRATION_CLOSED"
  | "GENERATING"
  | "DRAFT"
  | "APPROVED"
  | "PUBLISHED";

export type PeriodCreationSource = "MANUAL" | "AUTO";

export type SchedulingPeriod = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  registration_deadline: string;
  status: SchedulingPeriodStatus;
  created_by: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  creation_source: PeriodCreationSource;
};

export type CreatePeriodInput = {
  name: string;
  start_date: string;
  end_date: string;
  registration_deadline: string;
};

export type UpdatePeriodInput = CreatePeriodInput & {
  id: string;
};

export type PeriodPreset = {
  name: string;
  start_date: string;
  end_date: string;
};

export type ReopenPeriodInput = {
  id: string;
  registration_deadline: string;
};

export type PeriodAutomationConfig = {
  id: number;
  auto_create_enabled: boolean;
  create_days_before_start: number;
  deadline_days_before_start: number;
  deadline_time: string;
  timezone: string;
  updated_by: string | null;
  updated_at: string;
};

export type UpdatePeriodAutomationConfigInput = {
  auto_create_enabled: boolean;
  create_days_before_start: number;
  deadline_days_before_start: number;
  deadline_time: string;
};

export type AutomationRunHealth = {
  cron_exists: boolean;
  cron_active: boolean;
  cron_schedule: string | null;
  operational: boolean;
  last_run_status: string | null;
  last_run_message: string | null;
  last_run_started_at: string | null;
  last_run_ended_at: string | null;
};

export type AutomationHealth = {
  period_creation: AutomationRunHealth & {
    config_enabled: boolean;
    last_auto_period_at: string | null;
  };
  shift_creation: {
    trigger_enabled: boolean;
    enabled_config_count: number;
    total_config_count: number;
    operational: boolean;
    last_auto_shift_at: string | null;
  };
  schedule_generation: AutomationRunHealth;
};
