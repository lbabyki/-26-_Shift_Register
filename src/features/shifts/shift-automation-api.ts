import { supabase } from "../../lib/supabase";

import type {
  CreateShiftAutomationConfigInput,
  ShiftAutomationConfig,
  UpdateShiftAutomationConfigInput,
} from "./types";

const AUTOMATION_COLUMNS = `
  id,
  name,
  enabled,
  start_time,
  end_time,
  required_workers,
  min_male,
  min_female,
  weekdays,
  sort_order,
  created_by,
  created_at,
  updated_at
`;

export async function listShiftAutomationConfigs(): Promise<
  ShiftAutomationConfig[]
> {
  const { data, error } = await supabase
    .from("shift_automation_configs")
    .select(AUTOMATION_COLUMNS)
    .order("sort_order", { ascending: true })
    .order("start_time", { ascending: true });

  if (error) {
    throw new Error(`Không thể tải cấu hình ca tự động: ${error.message}`);
  }

  return (data ?? []) as ShiftAutomationConfig[];
}

export async function createShiftAutomationConfig(
  input: CreateShiftAutomationConfigInput,
): Promise<ShiftAutomationConfig> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("Không xác định được tài khoản Admin.");
  }

  const { data, error } = await supabase
    .from("shift_automation_configs")
    .insert({
      name: input.name.trim(),
      enabled: input.enabled,
      start_time: input.start_time,
      end_time: input.end_time,
      required_workers: input.required_workers,
      min_male: input.min_male,
      min_female: input.min_female,
      weekdays: input.weekdays,
      sort_order: input.sort_order,
      created_by: user.id,
    })
    .select(AUTOMATION_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Không thể tạo cấu hình ca tự động: ${error.message}`);
  }

  return data as ShiftAutomationConfig;
}

export async function updateShiftAutomationConfig(
  input: UpdateShiftAutomationConfigInput,
): Promise<ShiftAutomationConfig> {
  const { data, error } = await supabase
    .from("shift_automation_configs")
    .update({
      name: input.name.trim(),
      enabled: input.enabled,
      start_time: input.start_time,
      end_time: input.end_time,
      required_workers: input.required_workers,
      min_male: input.min_male,
      min_female: input.min_female,
      weekdays: input.weekdays,
      sort_order: input.sort_order,
    })
    .eq("id", input.id)
    .select(AUTOMATION_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Không thể cập nhật cấu hình ca tự động: ${error.message}`);
  }

  return data as ShiftAutomationConfig;
}

export async function deleteShiftAutomationConfig(
  configId: string,
): Promise<void> {
  const { error } = await supabase.rpc("delete_shift_automation_config_safe", {
    p_config_id: configId,
  });

  if (!error) {
    return;
  }

  console.error("delete_shift_automation_config_safe failed:", error);

  if (error.message.includes("already generated shifts")) {
    throw new Error(
      "Không thể xóa cấu hình vì cấu hình này đã từng sinh ca. Hãy tắt cấu hình thay vì xóa.",
    );
  }

  throw new Error(`Không thể xóa cấu hình ca tự động: ${error.message}`);
}

export async function runShiftAutomationForLatestPeriod(): Promise<number> {
  const { data, error } = await supabase.rpc(
    "apply_shift_automation_to_latest_period",
  );

  if (error) {
    console.error("apply_shift_automation_to_latest_period failed:", error);

    if (error.message.includes("No open scheduling period found")) {
      throw new Error("Không có kỳ OPEN phù hợp để tự động tạo ca.");
    }

    throw new Error(`Không thể chạy tự động tạo ca: ${error.message}`);
  }

  return typeof data === "number" ? data : Number(data ?? 0);
}
