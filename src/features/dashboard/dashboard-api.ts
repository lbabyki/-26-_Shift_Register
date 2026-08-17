import { supabase } from "../../lib/supabase";
import type {
  AdminDashboardSummary,
  UserDashboardSummary,
} from "./types";

export async function getAdminDashboardSummary(): Promise<AdminDashboardSummary> {
  const { data, error } = await supabase.rpc("get_admin_dashboard_summary");

  if (error) {
    throw new Error(`Không thể tải dữ liệu Dashboard Admin: ${error.message}`);
  }

  return data as AdminDashboardSummary;
}

export async function getUserDashboardSummary(): Promise<UserDashboardSummary> {
  const { data, error } = await supabase.rpc("get_user_dashboard_summary");

  if (error) {
    throw new Error(`Không thể tải dữ liệu Dashboard: ${error.message}`);
  }

  return data as UserDashboardSummary;
}
