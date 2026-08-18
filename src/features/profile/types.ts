export type ProfileGender = "MALE" | "FEMALE";

export type MyProfile = {
  id: string;
  email: string;
  full_name: string | null;
  gender: ProfileGender | null;
  phone_number: string | null;
  role: "OWNER" | "ADMIN" | "USER";
  status: "PENDING" | "ACTIVE" | "INACTIVE";
  max_shifts_per_week: number;
  max_shifts_per_day: number;
  created_at: string;
  updated_at: string;
};

export type UpdateMyProfileInput = {
  full_name: string;
  gender: ProfileGender;
  phone_number: string;
  max_shifts_per_week: number;
  max_shifts_per_day: number;
};
