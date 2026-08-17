import { useMemo, useState, type FormEvent } from "react";

import type {
  CreatePeriodInput,
  PeriodPreset,
  SchedulingPeriod,
  UpdatePeriodInput,
} from "./types";

type PeriodFormMode = "create" | "edit";

type PeriodFormProps = {
  mode: PeriodFormMode;
  initialPeriod?: SchedulingPeriod | null;
  preset?: PeriodPreset | null;
  lockPeriodDates?: boolean;
  isSubmitting: boolean;
  onCancel: () => void;
  onCreate: (input: CreatePeriodInput) => Promise<void>;
  onUpdate: (input: UpdatePeriodInput) => Promise<void>;
};

type PeriodFormValues = {
  name: string;
  start_date: string;
  end_date: string;
  registration_deadline: string;
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function toLocalDateTimeInput(value?: string | null): string {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return [
    date.getFullYear(),
    "-",
    pad(date.getMonth() + 1),
    "-",
    pad(date.getDate()),
    "T",
    pad(date.getHours()),
    ":",
    pad(date.getMinutes()),
  ].join("");
}

function buildValues(
  period?: SchedulingPeriod | null,
  preset?: PeriodPreset | null,
): PeriodFormValues {
  if (period) {
    return {
      name: period.name,
      start_date: period.start_date,
      end_date: period.end_date,
      registration_deadline: toLocalDateTimeInput(period.registration_deadline),
    };
  }

  if (preset) {
    return {
      name: preset.name,
      start_date: preset.start_date,
      end_date: preset.end_date,
      registration_deadline: "",
    };
  }

  return {
    name: "",
    start_date: "",
    end_date: "",
    registration_deadline: "",
  };
}

function countDaysInclusive(start: string, end: string): number | null {
  if (!start || !end) return null;

  const [startYear, startMonth, startDay] = start.split("-").map(Number);
  const [endYear, endMonth, endDay] = end.split("-").map(Number);

  const startTime = Date.UTC(startYear, startMonth - 1, startDay);
  const endTime = Date.UTC(endYear, endMonth - 1, endDay);

  if (endTime < startTime) return null;

  return Math.floor((endTime - startTime) / 86_400_000) + 1;
}

export function PeriodForm({
  initialPeriod,
  preset,
  lockPeriodDates = false,
  isSubmitting,
  mode,
  onCancel,
  onCreate,
  onUpdate,
}: PeriodFormProps) {
  const [values, setValues] = useState<PeriodFormValues>(
    buildValues(initialPeriod, preset),
  );

  const [validationError, setValidationError] = useState<string | null>(null);

  const periodDays = useMemo(
    () => countDaysInclusive(values.start_date, values.end_date),
    [values.start_date, values.end_date],
  );

  const validate = (): boolean => {
    if (!values.name.trim()) {
      setValidationError("Tên kỳ là bắt buộc.");
      return false;
    }

    if (!values.start_date || !values.end_date) {
      setValidationError("Vui lòng chọn ngày bắt đầu và kết thúc.");
      return false;
    }

    if (values.start_date > values.end_date) {
      setValidationError("Ngày bắt đầu không được sau ngày kết thúc.");
      return false;
    }

    if (!values.registration_deadline) {
      setValidationError("Vui lòng chọn hạn đăng ký.");
      return false;
    }

    const deadline = new Date(values.registration_deadline);
    const startDate = new Date(`${values.start_date}T00:00:00`);

    if (deadline.getTime() > startDate.getTime()) {
      setValidationError(
        "Hạn đăng ký phải trước hoặc bằng thời điểm bắt đầu kỳ.",
      );
      return false;
    }

    setValidationError(null);
    return true;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!validate()) return;

    const payload: CreatePeriodInput = {
      name: values.name.trim(),
      start_date: values.start_date,
      end_date: values.end_date,
      registration_deadline: new Date(
        values.registration_deadline,
      ).toISOString(),
    };

    if (mode === "create") {
      await onCreate(payload);
      return;
    }

    if (!initialPeriod) return;

    await onUpdate({
      id: initialPeriod.id,
      ...payload,
    });
  };

  return (
    <form className="period-form-grid" onSubmit={handleSubmit}>
      {validationError && (
        <div className="period-form-message error" role="alert">
          {validationError}
        </div>
      )}

      {periodDays !== null && periodDays !== 7 && (
        <div className="period-form-message warning">
          Kỳ hiện tại có {periodDays} ngày. Hệ thống khuyến nghị kỳ xếp ca gồm
          đúng 7 ngày.
        </div>
      )}

      <div className="field field-span-2">
        <label htmlFor={`${mode}-period-name`}>Tên kỳ</label>

        <input
          id={`${mode}-period-name`}
          type="text"
          value={values.name}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              name: event.target.value,
            }))
          }
          disabled={isSubmitting || lockPeriodDates}
          required
        />
      </div>

      <div className="field">
        <label htmlFor={`${mode}-start-date`}>Ngày bắt đầu</label>

        <input
          id={`${mode}-start-date`}
          type="date"
          value={values.start_date}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              start_date: event.target.value,
            }))
          }
          disabled={isSubmitting || lockPeriodDates}
          required
        />
      </div>

      <div className="field">
        <label htmlFor={`${mode}-end-date`}>Ngày kết thúc</label>

        <input
          id={`${mode}-end-date`}
          type="date"
          value={values.end_date}
          min={values.start_date || undefined}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              end_date: event.target.value,
            }))
          }
          disabled={isSubmitting || lockPeriodDates}
          required
        />
      </div>

      <div className="field field-span-2">
        <label htmlFor={`${mode}-registration-deadline`}>Hạn đăng ký</label>

        <input
          id={`${mode}-registration-deadline`}
          type="datetime-local"
          value={values.registration_deadline}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              registration_deadline: event.target.value,
            }))
          }
          disabled={isSubmitting}
          required
        />

        <span className="field-help">
          Sau thời điểm này người dùng không còn được thay đổi lịch đăng ký.
        </span>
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
            : mode === "create"
              ? "Tạo kỳ"
              : "Lưu thay đổi"}
        </button>
      </div>
    </form>
  );
}
