import { supabase } from "../../lib/supabase";

import type {
  CreateBulkShiftInput,
  CreateShiftInput,
  Shift,
  UpdateShiftInput,
} from "./types";

const SHIFT_COLUMNS = `
  id,
  period_id,
  shift_date,
  name,
  start_time,
  end_time,
  required_workers,
  min_male,
  min_female,
  creation_source,
  automation_config_id,
  created_at,
  updated_at
`;

export async function listShifts(periodId: string): Promise<Shift[]> {
  const { data, error } = await supabase
    .from("shifts")
    .select(SHIFT_COLUMNS)
    .eq("period_id", periodId)
    .order("shift_date", {
      ascending: true,
    })
    .order("start_time", {
      ascending: true,
    });

  if (error) {
    throw new Error(`Không thể tải danh sách ca: ${error.message}`);
  }

  return (data ?? []) as Shift[];
}

export async function createShift(input: CreateShiftInput): Promise<Shift> {
  const { data, error } = await supabase
    .from("shifts")
    .insert({
      period_id: input.period_id,

      shift_date: input.shift_date,

      name: input.name.trim(),

      start_time: input.start_time,

      end_time: input.end_time,

      required_workers: input.required_workers,

      min_male: input.min_male,

      min_female: input.min_female,
    })
    .select(SHIFT_COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("Đã tồn tại ca cùng tên, cùng ngày và cùng khung giờ.");
    }

    throw new Error(`Không thể tạo ca: ${error.message}`);
  }

  return data as Shift;
}

export async function createShiftsBulk(
  input: CreateBulkShiftInput,
): Promise<Shift[]> {
  const { data, error } = await supabase.rpc("create_shifts_bulk_safe", {
    p_period_id: input.period_id,
    p_shift_dates: input.shift_dates,
    p_name: input.name.trim(),
    p_start_time: input.start_time,
    p_end_time: input.end_time,
    p_required_workers: input.required_workers,
    p_min_male: input.min_male,
    p_min_female: input.min_female,
  });

  if (error) {
    console.error("create_shifts_bulk_safe failed:", error);

    if (
      error.message.includes("identical named shifts already exist") ||
      error.message.includes("already exist for selected dates")
    ) {
      throw new Error(
        "Một hoặc nhiều ngày đã có ca cùng tên và cùng khung giờ. Không có ca nào được tạo.",
      );
    }

    if (error.message.includes("Only OPEN")) {
      throw new Error("Chỉ có thể thêm ca khi kỳ đang mở đăng ký.");
    }

    if (error.message.includes("outside the scheduling period")) {
      throw new Error("Có ngày được chọn nằm ngoài kỳ xếp ca.");
    }

    if (error.message.includes("At least one shift date")) {
      throw new Error("Vui lòng chọn ít nhất một ngày áp dụng.");
    }

    throw new Error(`Không thể tạo ca hàng loạt: ${error.message}`);
  }

  return (data ?? []) as Shift[];
}

export async function updateShift(input: UpdateShiftInput): Promise<Shift> {
  const { data, error } = await supabase.rpc("update_shift_safe", {
    p_shift_id: input.id,

    p_shift_date: input.shift_date,

    p_name: input.name.trim(),

    p_start_time: input.start_time,

    p_end_time: input.end_time,

    p_required_workers: input.required_workers,

    p_min_male: input.min_male,

    p_min_female: input.min_female,
  });

  if (error) {
    console.error("update_shift_safe failed:", error);

    if (error.message.includes("users already registered")) {
      throw new Error("Không thể sửa ca vì đã có thành viên đăng ký.");
    }

    if (error.message.includes("after scheduling has started")) {
      throw new Error("Không thể sửa ca vì quá trình xếp lịch đã bắt đầu.");
    }

    if (error.message.includes("duplicate key")) {
      throw new Error("Đã tồn tại ca cùng tên, cùng ngày và cùng khung giờ.");
    }

    throw new Error(`Không thể cập nhật ca: ${error.message}`);
  }

  return data as Shift;
}

export async function deleteShift(shiftId: string): Promise<void> {
  const { error } = await supabase.rpc("delete_shift_safe", {
    p_shift_id: shiftId,
  });

  if (!error) {
    return;
  }

  console.error("delete_shift_safe failed:", error);

  if (error.message.includes("user registrations")) {
    throw new Error("Không thể xóa vì đã có thành viên đăng ký ca này.");
  }

  if (error.message.includes("schedule assignments")) {
    throw new Error("Không thể xóa vì ca đã được phân lịch.");
  }

  if (error.message.includes("after scheduling has started")) {
    throw new Error("Không thể xóa vì quá trình xếp lịch đã bắt đầu.");
  }

  throw new Error(`Không thể xóa ca: ${error.message}`);
}
