import { supabase } from "../../lib/supabase";
import type { MyProfile, UpdateMyProfileInput } from "./types";

export async function getMyProfile(): Promise<MyProfile> {
  const { data, error } = await supabase.rpc("get_my_profile");

  if (error) {
    throw new Error(`Không thể tải hồ sơ cá nhân: ${error.message}`);
  }

  if (!data) {
    throw new Error("Không tìm thấy hồ sơ cá nhân.");
  }

  return data as MyProfile;
}

export async function updateMyProfile(
  input: UpdateMyProfileInput,
): Promise<MyProfile> {
  const { data, error } = await supabase.rpc("update_my_profile_safe", {
    p_full_name: input.full_name.trim(),
    p_gender: input.gender,
    p_phone_number: input.phone_number.trim() || null,
    p_max_shifts_per_week: input.max_shifts_per_week,
    p_max_shifts_per_day: input.max_shifts_per_day,
  });

  if (error) {
    throw new Error(`Không thể cập nhật hồ sơ cá nhân: ${error.message}`);
  }

  return data as MyProfile;
}
