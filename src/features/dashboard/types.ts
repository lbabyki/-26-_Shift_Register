export type DashboardPeriodStatus =
  | "OPEN"
  | "REGISTRATION_CLOSED"
  | "GENERATING"
  | "DRAFT"
  | "APPROVED"
  | "PUBLISHED";

export type DashboardScheduleStatus = "DRAFT" | "APPROVED" | "PUBLISHED";

export type DashboardPeriod = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  registration_deadline: string;
  status: DashboardPeriodStatus;
};

export type DashboardSchedule = {
  id: string;
  status: DashboardScheduleStatus;
  generated_at: string | null;
  published_at: string | null;
};

export type AdminDashboardSummary = {
  active_members: number;
  male_members: number;
  female_members: number;
  pending_cover_requests: number;
  period: DashboardPeriod | null;
  schedule: DashboardSchedule | null;
  shift_count: number;
  registered_users: number;
  registered_shift_selections: number;
  staffing_target: number;
  assigned_slots: number;
  unfilled_slots: number;
};

export type UserDashboardShift = {
  assignment_id: string;
  shift_id: string;
  shift_date: string;
  shift_name: string;
  start_time: string;
  end_time: string;
};

export type UserDashboardSummary = {
  max_shifts_per_week: number;
  max_shifts_per_day: number;
  pending_cover_requests: number;
  registration_period: DashboardPeriod | null;
  registered_shift_count: number;
  registration_total_shifts: number;
  published_period: DashboardPeriod | null;
  published_schedule: DashboardSchedule | null;
  published_assignment_count: number;
  today_shift_count: number;
  next_shifts: UserDashboardShift[];
};
