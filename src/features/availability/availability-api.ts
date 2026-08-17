import { supabase } from "../../lib/supabase";

import type {
  AvailabilityPeriod,
  AvailabilityShift,
  MyAvailability,
  SubmitAvailabilityResult,
} from "./types";

const PERIOD_COLUMNS = `
  id,
  name,
  start_date,
  end_date,
  registration_deadline,
  status
`;

const SHIFT_COLUMNS = `
  id,
  period_id,
  shift_date,
  name,
  start_time,
  end_time,
  required_workers,
  min_male,
  min_female
`;

function todayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export async function listRegistrationPeriods(): Promise<AvailabilityPeriod[]> {
  const { data, error } = await supabase
    .from("scheduling_periods")
    .select(PERIOD_COLUMNS)
    .in("status", ["OPEN", "REGISTRATION_CLOSED"])
    .gte("end_date", todayLocalDate())
    .order("start_date", { ascending: true })
    .limit(8);

  if (error) {
    throw new Error(
      `Không thể tải các kỳ đăng ký ca: ${error.message}`,
    );
  }

  return (data ?? []) as AvailabilityPeriod[];
}

export async function listAvailabilityShifts(
  periodId: string,
): Promise<AvailabilityShift[]> {
  const { data, error } = await supabase
    .from("shifts")
    .select(SHIFT_COLUMNS)
    .eq("period_id", periodId)
    .order("shift_date", { ascending: true })
    .order("start_time", { ascending: true });

  if (error) {
    throw new Error(`Không thể tải ca làm: ${error.message}`);
  }

  return (data ?? []) as AvailabilityShift[];
}

export async function getMyAvailability(
  periodId: string,
): Promise<MyAvailability | null> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("Không xác định được tài khoản hiện tại.");
  }

  const { data, error } = await supabase
    .from("availabilities")
    .select(`
      id,
      period_id,
      submitted_at,
      updated_at,
      availability_shifts (
        shift_id
      )
    `)
    .eq("period_id", periodId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    throw new Error(`Không thể tải lịch đăng ký hiện tại: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  const relations = Array.isArray(data.availability_shifts)
    ? data.availability_shifts
    : [];

  return {
    id: data.id,
    period_id: data.period_id,
    submitted_at: data.submitted_at,
    updated_at: data.updated_at,
    selected_shift_ids: relations.map((item) => item.shift_id),
  };
}

export async function submitMyAvailability(
  periodId: string,
  shiftIds: string[],
): Promise<SubmitAvailabilityResult> {
  const { data, error } = await supabase.rpc(
    "submit_my_availability",
    {
      p_period_id: periodId,
      p_shift_ids: shiftIds,
    },
  );

  if (error) {
    console.error("submit_my_availability failed:", error);

    if (error.message.includes("deadline has passed")) {
      throw new Error("Đã hết hạn đăng ký ca cho kỳ này.");
    }

    if (error.message.includes("not open for registration")) {
      throw new Error("Kỳ này đã đóng đăng ký ca.");
    }

    if (error.message.includes("Only active users")) {
      throw new Error("Tài khoản của bạn không ở trạng thái hoạt động.");
    }

    if (error.message.includes("do not belong")) {
      throw new Error(
        "Danh sách ca không hợp lệ. Vui lòng tải lại trang và thử lại.",
      );
    }

    throw new Error(`Không thể lưu đăng ký ca: ${error.message}`);
  }

  return data as SubmitAvailabilityResult;
}
