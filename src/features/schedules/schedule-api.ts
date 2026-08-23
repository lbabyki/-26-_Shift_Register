import { supabase } from "../../lib/supabase";

import type {
  AppGender,
  GenerateScheduleResult,
  MyPublishedSchedule,
  MonthlyWorkloadSummary,
  ScheduleAssignmentCandidate,
  ScheduleMemberSummary,
  ScheduleOverview,
  SchedulePeriod,
  ScheduleRegistrationMember,
  ScheduleWorkflowResult,
} from "./types";

const PERIOD_COLUMNS = `
  id,
  name,
  start_date,
  end_date,
  registration_deadline,
  status,
  published_at
`;

export async function listSchedulePeriods(): Promise<SchedulePeriod[]> {
  const { data, error } = await supabase
    .from("scheduling_periods")
    .select(PERIOD_COLUMNS)
    .order("start_date", { ascending: false })
    .limit(20);

  if (error) {
    throw new Error(`Không thể tải danh sách kỳ xếp lịch: ${error.message}`);
  }

  return (data ?? []) as SchedulePeriod[];
}

export async function getScheduleOverview(
  periodId: string,
): Promise<ScheduleOverview> {
  const { data, error } = await supabase.rpc("get_schedule_overview", {
    p_period_id: periodId,
  });

  if (error) {
    throw new Error(`Không thể tải dữ liệu xếp lịch: ${error.message}`);
  }

  return data as ScheduleOverview;
}

export async function getScheduleMemberSummary(
  periodId: string,
): Promise<ScheduleMemberSummary[]> {
  const { data, error } = await supabase.rpc("get_schedule_member_summary", {
    p_period_id: periodId,
  });

  if (error) {
    throw new Error(
      `Không thể tải tổng quan thành viên trong kỳ: ${error.message}`,
    );
  }

  return (data ?? []) as ScheduleMemberSummary[];
}

export async function generateSchedule(
  periodId: string,
): Promise<GenerateScheduleResult> {
  const { data, error } = await supabase.rpc("generate_schedule_safe", {
    p_period_id: periodId,
  });

  if (error) {
    console.error("generate_schedule_safe failed:", error);

    if (error.message.includes("REGISTRATION_CLOSED or DRAFT")) {
      throw new Error("Hãy đóng đăng ký trước khi bắt đầu xếp lịch.");
    }

    if (error.message.includes("has no shifts")) {
      throw new Error("Kỳ này chưa có ca làm để xếp lịch.");
    }

    if (error.message.includes("cannot be regenerated")) {
      throw new Error("Lịch đã duyệt hoặc publish nên không thể sinh lại.");
    }

    throw new Error(`Không thể sinh lịch tự động: ${error.message}`);
  }

  return data as GenerateScheduleResult;
}

export async function listScheduleAssignmentCandidates(
  scheduleId: string,
  shiftId: string,
  preferredGender: AppGender | null,
): Promise<ScheduleAssignmentCandidate[]> {
  const { data, error } = await supabase.rpc(
    "get_schedule_assignment_candidates",
    {
      p_schedule_id: scheduleId,
      p_shift_id: shiftId,
      p_required_gender: preferredGender,
    },
  );

  if (error) {
    console.error("get_schedule_assignment_candidates failed:", error);
    throw new Error(`Không thể tải nhân viên có thể phân ca: ${error.message}`);
  }

  return (data ?? []) as ScheduleAssignmentCandidate[];
}

export async function assignUserToShift(
  scheduleId: string,
  shiftId: string,
  userId: string,
  preferredGender: AppGender | null,
): Promise<string> {
  const { data, error } = await supabase.rpc("assign_user_to_shift_safe", {
    p_schedule_id: scheduleId,
    p_shift_id: shiftId,
    p_user_id: userId,
    p_required_gender: preferredGender,
  });

  if (error) {
    console.error("assign_user_to_shift_safe failed:", error);

    if (error.message.includes("no empty slot")) {
      throw new Error("Ca này đã đạt số người mục tiêu.");
    }

    if (error.message.includes("weekly shift limit")) {
      throw new Error("Nhân viên đã đạt giới hạn số ca trong tuần.");
    }

    if (error.message.includes("daily shift limit")) {
      throw new Error("Nhân viên đã đạt giới hạn số ca trong ngày.");
    }

    if (error.message.includes("overlapping shift")) {
      throw new Error("Nhân viên đang có một ca khác bị trùng giờ.");
    }

    if (error.message.includes("DRAFT or PUBLISHED")) {
      throw new Error(
        "Chỉ lịch nháp hoặc lịch đã publish mới được chỉnh trực tiếp.",
      );
    }

    throw new Error(`Không thể phân nhân viên vào ca: ${error.message}`);
  }

  return data as string;
}

export async function removeScheduleAssignment(
  assignmentId: string,
): Promise<void> {
  const { error } = await supabase.rpc("remove_schedule_assignment_safe", {
    p_assignment_id: assignmentId,
  });

  if (error) {
    console.error("remove_schedule_assignment_safe failed:", error);
    throw new Error(`Không thể gỡ nhân viên khỏi ca: ${error.message}`);
  }
}

export async function approveSchedule(
  scheduleId: string,
): Promise<ScheduleWorkflowResult> {
  const { data, error } = await supabase.rpc("approve_schedule_safe", {
    p_schedule_id: scheduleId,
  });

  if (error) {
    console.error("approve_schedule_safe failed:", error);

    if (error.message.includes("Only DRAFT")) {
      throw new Error("Chỉ lịch nháp mới có thể được duyệt.");
    }

    throw new Error(`Không thể duyệt lịch: ${error.message}`);
  }

  return data as ScheduleWorkflowResult;
}

export async function publishSchedule(
  scheduleId: string,
): Promise<ScheduleWorkflowResult> {
  const { data, error } = await supabase.rpc("publish_schedule_safe", {
    p_schedule_id: scheduleId,
  });

  if (error) {
    console.error("publish_schedule_safe failed:", error);

    if (error.message.includes("Only APPROVED")) {
      throw new Error("Lịch phải được duyệt trước khi publish.");
    }

    throw new Error(`Không thể publish lịch: ${error.message}`);
  }

  return data as ScheduleWorkflowResult;
}

export async function discardDraftSchedule(
  periodId: string,
): Promise<ScheduleWorkflowResult> {
  const { data, error } = await supabase.rpc("discard_draft_schedule_safe", {
    p_period_id: periodId,
  });

  if (error) {
    console.error("discard_draft_schedule_safe failed:", error);

    if (error.message.includes("Only DRAFT")) {
      throw new Error("Chỉ lịch nháp mới có thể được hủy.");
    }

    throw new Error(`Không thể hủy lịch nháp: ${error.message}`);
  }

  return data as ScheduleWorkflowResult;
}

export async function getMyPublishedSchedule(
  periodId?: string,
): Promise<MyPublishedSchedule | null> {
  const { data, error } = await supabase.rpc("get_my_published_schedule", {
    p_period_id: periodId ?? null,
  });

  if (error) {
    throw new Error(`Không thể tải lịch làm chính thức: ${error.message}`);
  }

  return (data ?? null) as MyPublishedSchedule | null;
}

export async function getScheduleRegistrationOverview(
  periodId: string,
): Promise<ScheduleRegistrationMember[]> {
  const { data, error } = await supabase.rpc(
    "get_schedule_registration_overview",
    { p_period_id: periodId },
  );

  if (error) {
    throw new Error(`Không thể tải chi tiết đăng ký ca: ${error.message}`);
  }

  return (data ?? []) as ScheduleRegistrationMember[];
}

export async function getMonthlyWorkloadSummary(
  referenceDate: string,
  periodId?: string,
): Promise<MonthlyWorkloadSummary[]> {
  const { data, error } = await supabase.rpc("get_monthly_workload_summary", {
    p_reference_date: referenceDate,
    p_period_id: periodId ?? null,
  });

  if (error) {
    throw new Error(`Không thể tải cân bằng lịch theo tháng: ${error.message}`);
  }

  return (data ?? []) as MonthlyWorkloadSummary[];
}
