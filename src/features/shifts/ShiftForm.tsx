import { useState, type FormEvent } from "react";

import type { CreateShiftInput, Shift, UpdateShiftInput } from "./types";

type ShiftFormProps = {
  periodId: string;

  periodStartDate: string;

  periodEndDate: string;

  initialShift?: Shift | null;

  isSubmitting: boolean;

  onCancel: () => void;

  onCreate: (input: CreateShiftInput) => Promise<void>;

  onUpdate: (input: UpdateShiftInput) => Promise<void>;
};

type ShiftFormValues = {
  shift_date: string;

  name: string;

  start_time: string;

  end_time: string;

  required_workers: number;

  min_male: number;

  min_female: number;
};

function normalizeTime(value: string) {
  return value.slice(0, 5);
}

function buildValues(
  shift: Shift | null | undefined,
  startDate: string,
): ShiftFormValues {
  if (!shift) {
    return {
      shift_date: startDate,

      name: "",

      start_time: "08:00",

      end_time: "12:00",

      required_workers: 1,

      min_male: 0,

      min_female: 0,
    };
  }

  return {
    shift_date: shift.shift_date,

    name: shift.name,

    start_time: normalizeTime(shift.start_time),

    end_time: normalizeTime(shift.end_time),

    required_workers: shift.required_workers,

    min_male: shift.min_male,

    min_female: shift.min_female,
  };
}

export function ShiftForm({
  periodId,
  periodStartDate,
  periodEndDate,
  initialShift,
  isSubmitting,
  onCancel,
  onCreate,
  onUpdate,
}: ShiftFormProps) {
  const [values, setValues] = useState<ShiftFormValues>(
    buildValues(initialShift, periodStartDate),
  );

  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setValidationError(null);

    if (!values.name.trim()) {
      setValidationError("Tên ca là bắt buộc.");

      return;
    }

    if (
      values.shift_date < periodStartDate ||
      values.shift_date > periodEndDate
    ) {
      setValidationError("Ngày làm phải nằm trong kỳ xếp ca.");

      return;
    }

    if (values.start_time >= values.end_time) {
      setValidationError("Giờ bắt đầu phải trước giờ kết thúc.");

      return;
    }

    if (values.required_workers < 1) {
      setValidationError("Số người mục tiêu phải từ 1 trở lên.");

      return;
    }

    if (values.min_male < 0 || values.min_female < 0) {
      setValidationError("Mục tiêu nam/nữ không được âm.");

      return;
    }

    if (values.min_male + values.min_female > values.required_workers) {
      setValidationError(
        "Tổng mục tiêu Nam và Nữ không được vượt quá số người mục tiêu.",
      );

      return;
    }

    if (initialShift) {
      await onUpdate({
        id: initialShift.id,

        ...values,

        name: values.name.trim(),
      });

      return;
    }

    await onCreate({
      period_id: periodId,

      ...values,

      name: values.name.trim(),
    });
  };

  return (
    <form className="shift-form-grid" onSubmit={handleSubmit}>
      {validationError && (
        <div className="period-form-message error" role="alert">
          {validationError}
        </div>
      )}

      <div className="field">
        <label htmlFor="shift-date">Ngày làm</label>

        <input
          id="shift-date"
          type="date"
          min={periodStartDate}
          max={periodEndDate}
          value={values.shift_date}
          onChange={(event) =>
            setValues((current) => ({
              ...current,

              shift_date: event.target.value,
            }))
          }
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="field">
        <label htmlFor="shift-name">Tên ca</label>

        <input
          id="shift-name"
          type="text"
          placeholder="Ví dụ: Ca sáng"
          value={values.name}
          onChange={(event) =>
            setValues((current) => ({
              ...current,

              name: event.target.value,
            }))
          }
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="field">
        <label htmlFor="shift-start">Giờ bắt đầu</label>

        <input
          id="shift-start"
          type="time"
          value={values.start_time}
          onChange={(event) =>
            setValues((current) => ({
              ...current,

              start_time: event.target.value,
            }))
          }
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="field">
        <label htmlFor="shift-end">Giờ kết thúc</label>

        <input
          id="shift-end"
          type="time"
          value={values.end_time}
          onChange={(event) =>
            setValues((current) => ({
              ...current,

              end_time: event.target.value,
            }))
          }
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="field">
        <label htmlFor="required-workers">Số người cần</label>

        <input
          id="required-workers"
          type="number"
          min={1}
          step={1}
          value={values.required_workers}
          onChange={(event) =>
            setValues((current) => ({
              ...current,

              required_workers: Number(event.target.value),
            }))
          }
          disabled={isSubmitting}
          required
        />
      </div>

      <div />

      <div className="field">
        <label htmlFor="min-male">Mục tiêu Nam</label>

        <input
          id="min-male"
          type="number"
          min={0}
          step={1}
          value={values.min_male}
          onChange={(event) =>
            setValues((current) => ({
              ...current,

              min_male: Number(event.target.value),
            }))
          }
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="field">
        <label htmlFor="min-female">Mục tiêu Nữ</label>

        <input
          id="min-female"
          type="number"
          min={0}
          step={1}
          value={values.min_female}
          onChange={(event) =>
            setValues((current) => ({
              ...current,

              min_female: Number(event.target.value),
            }))
          }
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="shift-gender-note">
        Số người và tỷ lệ nam/nữ là <strong>mục tiêu xếp lịch</strong>. Có thể
        đặt Nam hoặc Nữ bằng 0; nếu lịch chưa đạt mục tiêu thì hệ thống chỉ cảnh
        báo, không khóa duyệt hoặc publish.
      </div>

      <div className="period-modal-actions">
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
            : initialShift
              ? "Lưu thay đổi"
              : "Tạo ca"}
        </button>
      </div>
    </form>
  );
}
