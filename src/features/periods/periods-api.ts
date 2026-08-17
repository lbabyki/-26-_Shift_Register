import { supabase } from "../../lib/supabase";
import type {
  CreatePeriodInput,
  SchedulingPeriod,
  UpdatePeriodInput,
} from "./types";

const PERIOD_COLUMNS = `
  id,
  name,
  start_date,
  end_date,
  registration_deadline,
  status,
  created_by,
  published_at,
  created_at,
  updated_at
`;

export async function listPeriods(): Promise<SchedulingPeriod[]> {
  const { data, error } = await supabase
    .from("scheduling_periods")
    .select(PERIOD_COLUMNS)
    .order("start_date", {
      ascending: false,
    });

  if (error) {
    throw new Error(`Không thể tải danh sách kỳ xếp ca: ${error.message}`);
  }

  return (data ?? []) as SchedulingPeriod[];
}

export async function createPeriod(
  input: CreatePeriodInput,
): Promise<SchedulingPeriod> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("Không xác định được tài khoản Admin.");
  }

  const { data, error } = await supabase
    .from("scheduling_periods")
    .insert({
      name: input.name,
      start_date: input.start_date,
      end_date: input.end_date,
      registration_deadline: input.registration_deadline,
      status: "OPEN",
      created_by: user.id,
    })
    .select(PERIOD_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Không thể tạo kỳ xếp ca: ${error.message}`);
  }

  return data as SchedulingPeriod;
}

export async function updatePeriod(
  input: UpdatePeriodInput,
): Promise<SchedulingPeriod> {
  const { data, error } = await supabase
    .from("scheduling_periods")
    .update({
      name: input.name,
      start_date: input.start_date,
      end_date: input.end_date,
      registration_deadline: input.registration_deadline,
    })
    .eq("id", input.id)
    .eq("status", "OPEN")
    .select(PERIOD_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Không thể cập nhật kỳ xếp ca: ${error.message}`);
  }

  return data as SchedulingPeriod;
}

export async function closePeriodRegistration(
  periodId: string,
): Promise<SchedulingPeriod> {
  const { data, error } = await supabase.rpc(
    "close_registration_and_generate_schedule_safe",
    {
      p_period_id: periodId,
    },
  );

  if (error) {
    console.error("close_registration_and_generate_schedule_safe:", error);

    if (error.message.includes("has no shifts")) {
      throw new Error("Không thể đóng và xếp lịch vì kỳ này chưa có ca làm.");
    }

    if (error.message.includes("Only OPEN")) {
      throw new Error("Chỉ kỳ đang mở đăng ký mới có thể đóng.");
    }

    throw new Error(`Không thể đóng đăng ký và sinh lịch: ${error.message}`);
  }

  return data as SchedulingPeriod;
}
export async function deletePeriod(periodId: string): Promise<void> {
  const { error } = await supabase.rpc("delete_scheduling_period_safe", {
    p_period_id: periodId,
  });

  if (error) {
    let message = "Không thể xóa kỳ xếp ca.";

    if (error.message.includes("shifts already exist")) {
      message = "Không thể xóa vì kỳ này đã có ca làm.";
    }

    if (error.message.includes("availability data already exists")) {
      message = "Không thể xóa vì đã có thành viên đăng ký lịch.";
    }

    if (error.message.includes("schedule data already exists")) {
      message = "Không thể xóa vì kỳ này đã có lịch được tạo.";
    }

    if (error.message.includes("Only OPEN")) {
      message = "Chỉ kỳ đang mở đăng ký mới được phép xóa.";
    }

    throw new Error(message);
  }
}
export async function reopenPeriodRegistration(
  periodId: string,
  registrationDeadline: string,
): Promise<SchedulingPeriod> {
  const { data, error } = await supabase.rpc("reopen_scheduling_period", {
    p_period_id: periodId,
    p_registration_deadline: registrationDeadline,
  });

  if (error) {
    console.error("reopen_scheduling_period:", error);

    if (error.message.includes("deadline must be in the future")) {
      throw new Error("Deadline mới phải nằm trong tương lai.");
    }

    if (error.message.includes("Only REGISTRATION_CLOSED")) {
      throw new Error("Chỉ kỳ đã đóng đăng ký mới được mở lại.");
    }

    throw new Error("Không thể mở lại đăng ký.");
  }

  return data as SchedulingPeriod;
}
