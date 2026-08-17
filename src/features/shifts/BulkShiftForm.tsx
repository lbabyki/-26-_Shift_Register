import { useMemo, useState, type FormEvent } from "react";

import type { CreateBulkShiftInput } from "./types";

type BulkShiftFormProps = {
  periodId: string;
  periodStartDate: string;
  periodEndDate: string;
  isSubmitting: boolean;
  onCancel: () => void;
  onCreate: (input: CreateBulkShiftInput) => Promise<void>;
};

type BulkShiftFormValues = {
  name: string;
  start_time: string;
  end_time: string;
  required_workers: number;
  min_male: number;
  min_female: number;
};

const defaultValues: BulkShiftFormValues = {
  name: "",
  start_time: "08:00",
  end_time: "12:00",
  required_workers: 1,
  min_male: 0,
  min_female: 0,
};

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDateOnly(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPeriodDates(startDate: string, endDate: string): string[] {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  const dates: string[] = [];

  const current = new Date(start);

  while (current.getTime() <= end.getTime()) {
    dates.push(formatDateOnly(current));
    current.setDate(current.getDate() + 1);
  }

  return dates;
}

function formatDayLabel(value: string) {
  const date = parseDateOnly(value);

  const weekday = new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
  }).format(date);

  const displayDate = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  }).format(date);

  return {
    weekday,
    displayDate,
  };
}

export function BulkShiftForm({
  periodId,
  periodStartDate,
  periodEndDate,
  isSubmitting,
  onCancel,
  onCreate,
}: BulkShiftFormProps) {
  const periodDates = useMemo(
    () => getPeriodDates(periodStartDate, periodEndDate),
    [periodEndDate, periodStartDate],
  );

  const [selectedDates, setSelectedDates] = useState<Set<string>>(
    () => new Set(periodDates),
  );

  const [values, setValues] = useState<BulkShiftFormValues>(defaultValues);
  const [validationError, setValidationError] = useState<string | null>(null);

  const toggleDate = (date: string) => {
    setSelectedDates((current) => {
      const next = new Set(current);

      if (next.has(date)) {
        next.delete(date);
      } else {
        next.add(date);
      }

      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    if (selectedDates.size === 0) {
      setValidationError("Vui lòng chọn ít nhất một ngày áp dụng.");
      return;
    }

    if (!values.name.trim()) {
      setValidationError("Tên ca là bắt buộc.");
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

    await onCreate({
      period_id: periodId,
      shift_dates: Array.from(selectedDates).sort(),
      name: values.name.trim(),
      start_time: values.start_time,
      end_time: values.end_time,
      required_workers: values.required_workers,
      min_male: values.min_male,
      min_female: values.min_female,
    });
  };

  return (
    <form className="shift-form-grid bulk-shift-form" onSubmit={handleSubmit}>
      {validationError && (
        <div className="period-form-message error" role="alert">
          {validationError}
        </div>
      )}

      <div className="bulk-shift-date-section">
        <div className="bulk-shift-date-heading">
          <div>
            <strong>Ngày áp dụng</strong>
            <p>
              Chọn một hoặc nhiều ngày. Hệ thống sẽ tạo cùng loại ca cho tất cả
              ngày đã chọn.
            </p>
          </div>

          <div className="bulk-shift-date-actions">
            <button
              type="button"
              className="ghost-button"
              onClick={() => setSelectedDates(new Set(periodDates))}
              disabled={isSubmitting}
            >
              Chọn cả kỳ
            </button>

            <button
              type="button"
              className="ghost-button"
              onClick={() => setSelectedDates(new Set())}
              disabled={isSubmitting}
            >
              Bỏ chọn
            </button>
          </div>
        </div>

        <div className="bulk-shift-date-grid">
          {periodDates.map((date) => {
            const label = formatDayLabel(date);
            const selected = selectedDates.has(date);

            return (
              <button
                key={date}
                type="button"
                className={`bulk-shift-date-option ${selected ? "selected" : ""}`}
                aria-pressed={selected}
                onClick={() => toggleDate(date)}
                disabled={isSubmitting}
              >
                <span className="bulk-shift-date-check">
                  {selected ? "✓" : ""}
                </span>

                <span>
                  <strong>{label.weekday}</strong>
                  <small>{label.displayDate}</small>
                </span>
              </button>
            );
          })}
        </div>

        <div className="bulk-shift-selected-summary">
          Đã chọn <strong>{selectedDates.size}</strong> / {periodDates.length}{" "}
          ngày. Khi lưu sẽ tạo <strong>{selectedDates.size}</strong> ca.
        </div>
      </div>

      <div className="field field-span-2">
        <label htmlFor="bulk-shift-name">Tên ca</label>
        <input
          id="bulk-shift-name"
          type="text"
          placeholder="Ví dụ: Ca sáng"
          value={values.name}
          onChange={(event) =>
            setValues((current) => ({ ...current, name: event.target.value }))
          }
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="field">
        <label htmlFor="bulk-shift-start">Giờ bắt đầu</label>
        <input
          id="bulk-shift-start"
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
        <label htmlFor="bulk-shift-end">Giờ kết thúc</label>
        <input
          id="bulk-shift-end"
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

      <div className="field field-span-2">
        <label htmlFor="bulk-required-workers">Số người cần mỗi ca</label>
        <input
          id="bulk-required-workers"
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

      <div className="field">
        <label htmlFor="bulk-min-male">Mục tiêu Nam</label>
        <input
          id="bulk-min-male"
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
        <label htmlFor="bulk-min-female">Mục tiêu Nữ</label>
        <input
          id="bulk-min-female"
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
        Số người và tỷ lệ nam/nữ là <strong>mục tiêu</strong>, không phải điều
        kiện bắt buộc để duyệt lịch. Có thể tạo ca chỉ cần 1 người và đặt mục
        tiêu Nam/Nữ bằng 0.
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
          disabled={isSubmitting || selectedDates.size === 0}
        >
          {isSubmitting ? "Đang tạo..." : `Tạo ${selectedDates.size} ca`}
        </button>
      </div>
    </form>
  );
}
