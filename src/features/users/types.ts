export type AppGender = "MALE" | "FEMALE";
export type AppRole = "OWNER" | "ADMIN" | "USER";
export type UserStatus = "PENDING" | "ACTIVE" | "INACTIVE";
export type EditableUserStatus = "ACTIVE" | "INACTIVE";

export type AdminUser = {
  id: string;
  email: string;
  full_name: string | null;
  gender: AppGender | null;
  phone_number: string | null;
  role: AppRole;
  status: UserStatus;
  max_shifts_per_week: number;
  max_shifts_per_day: number;
  approved_by?: string | null;
  approved_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type CreateUserInput = {
  email: string;
  password: string;
  full_name: string;
  gender: AppGender;
  phone_number: string;
  max_shifts_per_week: number;
  max_shifts_per_day: number;
};

export type UpdateUserInput = {
  id: string;
  full_name: string;
  gender: AppGender;
  phone_number: string;
  status: EditableUserStatus;
  max_shifts_per_week: number;
  max_shifts_per_day: number;
};
