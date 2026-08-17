export type ShiftCreationSource = "MANUAL" | "AUTO";

export type Shift = {
  id: string;
  period_id: string;
  shift_date: string;
  name: string;
  start_time: string;
  end_time: string;
  required_workers: number;
  min_male: number;
  min_female: number;
  creation_source: ShiftCreationSource;
  automation_config_id: string | null;
  created_at: string;
  updated_at: string;
};

export type CreateShiftInput = {
  period_id: string;
  shift_date: string;
  name: string;
  start_time: string;
  end_time: string;
  required_workers: number;
  min_male: number;
  min_female: number;
};

export type CreateBulkShiftInput = {
  period_id: string;
  shift_dates: string[];
  name: string;
  start_time: string;
  end_time: string;
  required_workers: number;
  min_male: number;
  min_female: number;
};

export type UpdateShiftInput = {
  id: string;
  shift_date: string;
  name: string;
  start_time: string;
  end_time: string;
  required_workers: number;
  min_male: number;
  min_female: number;
};

export type ShiftAutomationConfig = {
  id: string;
  name: string;
  enabled: boolean;
  start_time: string;
  end_time: string;
  required_workers: number;
  min_male: number;
  min_female: number;
  weekdays: number[];
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type CreateShiftAutomationConfigInput = {
  name: string;
  enabled: boolean;
  start_time: string;
  end_time: string;
  required_workers: number;
  min_male: number;
  min_female: number;
  weekdays: number[];
  sort_order: number;
};

export type UpdateShiftAutomationConfigInput =
  CreateShiftAutomationConfigInput & {
    id: string;
  };
