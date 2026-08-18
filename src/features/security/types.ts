export type SecurityAccountRole = "OWNER" | "ADMIN" | "USER";
export type SecurityAccountStatus = "PENDING" | "ACTIVE" | "INACTIVE";

export type PasswordSecurityMetadata = {
  user_id: string;
  last_password_changed_at: string | null;
  last_changed_by: string | null;
  last_change_source:
    | "UNKNOWN"
    | "ACCOUNT_CREATED"
    | "SELF_CHANGE"
    | "RECOVERY"
    | "ADMIN_RESET"
    | "OWNER_RESET";
  reset_count: number;
  created_at: string;
  updated_at: string;
};

export type OwnerManagedAccount = {
  id: string;
  email: string;
  full_name: string | null;
  gender: "MALE" | "FEMALE" | null;
  phone_number: string | null;
  role: SecurityAccountRole;
  status: SecurityAccountStatus;
  max_shifts_per_week: number;
  max_shifts_per_day: number;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  password_security: PasswordSecurityMetadata | null;
};

export type CreateAdminAccountInput = {
  email: string;
  password: string;
  full_name: string;
};

export type UpdateAdminAccountInput = {
  id: string;
  full_name: string;
  status: "ACTIVE" | "INACTIVE";
};
