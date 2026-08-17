export type AvailabilityPeriodStatus = "OPEN" | "REGISTRATION_CLOSED";

export type AvailabilityPeriod = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  registration_deadline: string;
  status: AvailabilityPeriodStatus;
};

export type AvailabilityShift = {
  id: string;
  period_id: string;

  shift_date: string;

  name: string;

  start_time: string;
  end_time: string;

  required_workers: number;

  min_male: number;
  min_female: number;
};

export type MyAvailability = {
  id: string;

  period_id: string;

  submitted_at: string;
  updated_at: string;

  selected_shift_ids: string[];
};

export type SubmitAvailabilityResult = {
  availability_id: string;

  period_id: string;

  selected_count: number;

  submitted_at: string;
};
