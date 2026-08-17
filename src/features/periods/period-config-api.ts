import { supabase } from "../../lib/supabase";

import type {
  AutomationHealth,
  PeriodAutomationConfig,
  UpdatePeriodAutomationConfigInput,
} from "./types";

export async function getPeriodAutomationConfig(): Promise<PeriodAutomationConfig> {
  const { data, error } = await supabase
    .from("scheduling_period_config")
    .select("*")
    .eq("id", 1)
    .single();

  if (error) {
    throw new Error(`Không thể tải cấu hình tự động: ${error.message}`);
  }

  return data as PeriodAutomationConfig;
}

export async function getAutomationHealth(): Promise<AutomationHealth> {
  const { data, error } = await supabase.rpc("get_automation_health");

  if (error) {
    throw new Error(
      `Không thể kiểm tra trạng thái automation: ${error.message}`,
    );
  }

  return data as AutomationHealth;
}

export async function updatePeriodAutomationConfig(
  input: UpdatePeriodAutomationConfigInput,
): Promise<PeriodAutomationConfig> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Không xác định được tài khoản Admin.");
  }

  const { data, error } = await supabase
    .from("scheduling_period_config")
    .update({
      auto_create_enabled: input.auto_create_enabled,
      create_days_before_start: input.create_days_before_start,
      deadline_days_before_start: input.deadline_days_before_start,
      deadline_time: input.deadline_time,
      updated_by: user.id,
    })
    .eq("id", 1)
    .select()
    .single();

  if (error) {
    throw new Error(`Không thể lưu cấu hình: ${error.message}`);
  }

  return data as PeriodAutomationConfig;
}
