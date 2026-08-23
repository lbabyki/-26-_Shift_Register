export type ScheduleStatus = "DRAFT" | "APPROVED" | "PUBLISHED";

export type SchedulePeriodStatus =
  | "OPEN"
  | "REGISTRATION_CLOSED"
  | "GENERATING"
  | "DRAFT"
  | "APPROVED"
  | "PUBLISHED";

export type AppGender = "MALE" | "FEMALE";

export type SchedulePeriod = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  registration_deadline: string;
  status: SchedulePeriodStatus;
  published_at: string | null;
};

export type ScheduleRecord = {
  id: string;
  period_id: string;
  status: ScheduleStatus;
  generated_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  published_by: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ScheduleAssignment = {
  id: string;
  user_id: string;
  full_name: string | null;
  email: string;
  gender: AppGender | null;
  source: "AUTO" | "MANUAL" | "TRANSFER" | "SWAP";
};

export type ScheduleShiftOverview = {
  id: string;
  period_id: string;
  shift_date: string;
  name: string;
  start_time: string;
  end_time: string;
  required_workers: number;
  min_male: number;
  min_female: number;
  registered_total: number;
  registered_male: number;
  registered_female: number;
  assigned_total: number;
  assigned_male: number;
  assigned_female: number;
  assignments: ScheduleAssignment[];
};

export type ScheduleOverview = {
  period: SchedulePeriod;
  schedule: ScheduleRecord | null;
  shift_count: number;
  registered_users: number;
  shifts: ScheduleShiftOverview[];
};

export type GenerateScheduleResult = {
  schedule_id: string;
  period_id: string;
  status: "DRAFT";
  total_assignments: number;
  covered_shifts: number;
  uncovered_shifts: number;
};

export type ScheduleWorkflowResult = {
  schedule_id?: string;
  period_id: string;
  status: SchedulePeriodStatus | ScheduleStatus;
  warning_shifts?: number;
};

export type ScheduleAssignmentCandidate = {
  id: string;
  full_name: string | null;
  email: string;
  display_name: string;
  gender: AppGender | null;
  registered_for_shift: boolean;
  gender_preference_match: boolean;
  week_assigned_count: number;
  max_shifts_per_week: number;
  day_assigned_count: number;
  max_shifts_per_day: number;
  available_shift_count: number;
  priority_score: number;
};

export type ScheduleMemberSummary = {
  id: string;
  full_name: string | null;
  email: string;
  gender: AppGender | null;
  max_shifts_per_week: number;
  max_shifts_per_day: number;
  registered_shift_count: number;
};

export type ScheduleRegisteredShift = {
  shift_id: string;
  shift_date: string;
  name: string;
  start_time: string;
  end_time: string;
  assigned: boolean;
};

export type ScheduleRegistrationMember = {
  id: string;
  full_name: string | null;
  email: string;
  gender: AppGender | null;
  submitted_at: string;
  registered_shifts: ScheduleRegisteredShift[];
};

export type MonthlyWorkloadSummary = {
  id: string;
  full_name: string | null;
  email: string;
  gender: AppGender | null;
  sunday_days: number;
  saturday_days: number;
  weekday_days: number;
  completed_sunday_days: number;
  completed_saturday_days: number;
  weighted_score: number;
  sunday_target_met: boolean;
  registered_sunday_shifts: number;
  registered_saturday_shifts: number;
};

export type ScheduleSlotRequirement = AppGender | null;

export type MyPublishedShift = {
  assignment_id: string;
  source: "AUTO" | "MANUAL" | "TRANSFER" | "SWAP";
  shift: {
    id: string;
    shift_date: string;
    name: string;
    start_time: string;
    end_time: string;
  };
};

export type MyPublishedSchedule = {
  period: {
    id: string;
    name: string;
    start_date: string;
    end_date: string;
    published_at: string | null;
  };
  schedule: {
    id: string;
    status: "PUBLISHED";
    published_at: string | null;
  };
  assignments: MyPublishedShift[];
};
