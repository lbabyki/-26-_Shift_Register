import { useState, type FormEvent } from "react";
import type {
  AdminUser,
  AppGender,
  CreateUserInput,
  EditableUserStatus,
  UpdateUserInput,
} from "./types.ts";

type UserFormMode = "create" | "edit";

type UserFormValues = {
  email: string;
  password: string;
  full_name: string;
  gender: AppGender;
  phone_number: string;
  status: EditableUserStatus;
  max_shifts_per_week: number;
  max_shifts_per_day: number;
};

type UserFormProps = {
  mode: UserFormMode;
  initialUser?: AdminUser | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onCreate: (input: CreateUserInput) => Promise<void>;
  onUpdate: (input: UpdateUserInput) => Promise<void>;
};

const defaultValues: UserFormValues = {
  email: "",
  password: "",
  full_name: "",
  gender: "MALE",
  phone_number: "",
  status: "ACTIVE",
  max_shifts_per_week: 7,
  max_shifts_per_day: 1,
};

function buildValues(user?: AdminUser | null): UserFormValues {
  if (!user) {
    return { ...defaultValues };
  }

  return {
    email: user.email,
    password: "",
    full_name: user.full_name ?? "",
    gender: user.gender ?? "MALE",
    phone_number: user.phone_number ?? "",
    status: user.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    max_shifts_per_week: user.max_shifts_per_week,
    max_shifts_per_day: user.max_shifts_per_day,
  };
}

export function UserForm({
  initialUser,
  isSubmitting,
  mode,
  onCancel,
  onCreate,
  onUpdate,
}: UserFormProps) {
  const [values, setValues] = useState<UserFormValues>(
    buildValues(initialUser),
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (mode === "create") {
      await onCreate({
        email: values.email.trim(),
        password: values.password,
        full_name: values.full_name.trim(),
        gender: values.gender,
        phone_number: values.phone_number.trim(),
        max_shifts_per_week: values.max_shifts_per_week,
        max_shifts_per_day: values.max_shifts_per_day,
      });
      return;
    }

    if (!initialUser || initialUser.status === "PENDING") {
      return;
    }

    await onUpdate({
      id: initialUser.id,
      full_name: values.full_name.trim(),
      gender: values.gender,
      phone_number: values.phone_number.trim(),
      status: values.status,
      max_shifts_per_week: values.max_shifts_per_week,
      max_shifts_per_day: values.max_shifts_per_day,
    });
  };

  return (
    <form className="user-modal-form" onSubmit={handleSubmit}>
      <div className="field field-span-2">
        <label htmlFor={`${mode}-full-name`}>Họ và tên</label>
        <input
          id={`${mode}-full-name`}
          type="text"
          value={values.full_name}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              full_name: event.target.value,
            }))
          }
          disabled={isSubmitting}
          placeholder="Nhập họ và tên"
          required
        />
      </div>

      <div className="field">
        <label htmlFor={`${mode}-gender`}>Giới tính</label>
        <select
          id={`${mode}-gender`}
          value={values.gender}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              gender: event.target.value as AppGender,
            }))
          }
          disabled={isSubmitting}
        >
          <option value="MALE">Nam</option>
          <option value="FEMALE">Nữ</option>
        </select>
      </div>

      {mode === "edit" && (
        <div className="field">
          <label htmlFor="edit-status">Trạng thái</label>
          <select
            id="edit-status"
            value={values.status}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                status: event.target.value as EditableUserStatus,
              }))
            }
            disabled={isSubmitting}
          >
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="INACTIVE">Đã khóa</option>
          </select>
        </div>
      )}

      <div className="field field-span-2">
        <label htmlFor={`${mode}-email`}>Email</label>
        <input
          id={`${mode}-email`}
          type="email"
          autoComplete={mode === "create" ? "email" : undefined}
          value={values.email}
          onChange={(event) => {
            if (mode !== "create") return;

            setValues((current) => ({
              ...current,
              email: event.target.value,
            }));
          }}
          disabled={isSubmitting || mode === "edit"}
          readOnly={mode === "edit"}
          placeholder="example@gmail.com"
          required
        />

        {mode === "edit" && (
          <span className="field-help">
            Email không được chỉnh sửa tại màn hình này.
          </span>
        )}
      </div>

      <div className="field field-span-2">
        <label htmlFor={`${mode}-phone`}>Số điện thoại</label>
        <input
          id={`${mode}-phone`}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={values.phone_number}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              phone_number: event.target.value,
            }))
          }
          disabled={isSubmitting}
          placeholder="0912345678"
        />
        <span className="field-help">
          Dùng để Admin liên hệ qua điện thoại hoặc Zalo.
        </span>
      </div>

      {mode === "create" && (
        <div className="field field-span-2">
          <label htmlFor="create-password">Mật khẩu</label>
          <input
            id="create-password"
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                password: event.target.value,
              }))
            }
            disabled={isSubmitting}
            placeholder="Tối thiểu 6 ký tự"
            required
            minLength={6}
          />
          <span className="field-help">
            Tài khoản do Admin tạo sẽ ACTIVE ngay và có thể đăng nhập.
          </span>
        </div>
      )}

      <div className="field">
        <label htmlFor={`${mode}-weekly-limit`}>Số ca tối đa / tuần</label>
        <input
          id={`${mode}-weekly-limit`}
          type="number"
          min={1}
          step={1}
          value={values.max_shifts_per_week}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              max_shifts_per_week: Number(event.target.value),
            }))
          }
          disabled={isSubmitting}
          required
        />
        <span className="field-help">Mặc định tài khoản mới: 7 ca/tuần.</span>
      </div>

      <div className="field">
        <label htmlFor={`${mode}-daily-limit`}>Số ca tối đa / ngày</label>
        <input
          id={`${mode}-daily-limit`}
          type="number"
          min={1}
          step={1}
          value={values.max_shifts_per_day}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              max_shifts_per_day: Number(event.target.value),
            }))
          }
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="user-modal-actions">
        <button
          type="button"
          className="secondary-button"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Hủy
        </button>
        <button
          type="submit"
          className="primary-button"
          disabled={isSubmitting}
        >
          {isSubmitting
            ? "Đang lưu..."
            : mode === "create"
              ? "Thêm thành viên"
              : "Lưu thay đổi"}
        </button>
      </div>
    </form>
  );
}
