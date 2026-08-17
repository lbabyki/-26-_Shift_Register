export type ShiftCoverStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED";

export type ShiftCoverAssignmentOption = {
  assignment_id: string;
  schedule_id: string;
  period_id: string;
  shift_id: string;
  shift_date: string;
  shift_name: string;
  start_time: string;
  end_time: string;
  has_pending_request: boolean;
  pending_request_id: string | null;
};

export type ShiftCoverCandidate = {
  id: string;
  full_name: string | null;
  email: string;
  display_name: string;
  gender: "MALE" | "FEMALE" | null;
  registered_for_shift: boolean;
  week_assigned_count: number;
  max_shifts_per_week: number;
  day_assigned_count: number;
  max_shifts_per_day: number;
  available_shift_count: number;
  priority_score: number;
};

export type ShiftCoverRequest = {
  id: string;
  status: ShiftCoverStatus;
  requester_note: string | null;
  admin_note: string | null;
  created_at: string;
  approved_at: string | null;
  rejected_at: string | null;
  cancelled_at: string | null;
  requester_user: {
    id: string;
    full_name: string | null;
    email: string;
  };
  requested_user: {
    id: string;
    full_name: string | null;
    email: string;
  };
  assignment: {
    id: string;
    shift_id: string;
    shift_date: string;
    shift_name: string;
    start_time: string;
    end_time: string;
  };
};
