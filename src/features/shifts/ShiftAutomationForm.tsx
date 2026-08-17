import { useState, type FormEvent } from "react";

import type {
  CreateShiftAutomationConfigInput,
  ShiftAutomationConfig,
  UpdateShiftAutomationConfigInput,
} from "./types";

type ShiftAutomationFormProps = {
  initialConfig?: ShiftAutomationConfig | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onCreate: (input: CreateShiftAutomationConfigInput) => Promise<void>;
  onUpdate: (input: UpdateShiftAutomationConfigInput) => Promise<void>;
};

type FormValues = {
  name: string;
  enabled: boolean;
  start_time: string;
  end_time: string;
  required_workers: number;
  min_male: number;
  min_female: number;
  weekdays: number[];
  sort_order: number;
};

const WEEKDAYS = [
  { value: 1, label: "T2" },
  { value: 2, label: "T3" },
  { value: 3, label: "T4" },
  { value: 4, label: "T5" },
  { value: 5, label: "T6" },
  { value: 6, label: "T7" },
  { value: 7, label: "CN" },
];

function normalizeTime(value: string) {
  return value.slice(0, 5);
}

function buildValues(config?: ShiftAutomationConfig | null): FormValues {
  if (!config) {
    return {
      name: "",
      enabled: true,
      start_time: "08:00",
      end_time: "12:00",
      required_workers: 1,
      min_male: 0,
      min_female: 0,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      sort_order: 0,
    };
  }

  return {
    name: config.name,
    enabled: config.enabled,
    start_time: normalizeTime(config.start_time),
    end_time: normalizeTime(config.end_time),
    required_workers: config.required_workers,
    min_male: config.min_male,
    min_female: config.min_female,
    weekdays: [...config.weekdays],
    sort_order: config.sort_order,
  };
}

export function ShiftAutomationForm({
  initialConfig,
  isSubmitting,
  onCancel,
  onCreate,
  onUpdate,
}: ShiftAutomationFormProps) {
  const [values, setValues] = useState<FormValues>(buildValues(initialConfig));
  const [validationError, setValidationError] = useState<string | null>(null);

  const toggleWeekday = (weekday: number) => {
    setValues((current) => ({
      ...current,
      weekdays: current.weekdays.includes(weekday)
        ? current.weekdays.filter((item) => item !== weekday)
        : [...current.weekdays, weekday].sort((a, b) => a - b),
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    if (!values.name.trim()) {
      setValidationError("Tên loại ca là bắt buộc.");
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

    if (values.weekdays.length === 0) {
      setValidationError("Phải chọn ít nhất một ngày áp dụng.");
      return;
    }

    const payload: CreateShiftAutomationConfigInput = {
      name: values.name.trim(),
      enabled: values.enabled,
      start_time: values.start_time,
      end_time: values.end_time,
      required_workers: values.required_workers,
      min_male: values.min_male,
      min_female: values.min_female,
      weekdays: values.weekdays,
      sort_order: values.sort_order,
    };

    if (!initialConfig) {
      await onCreate(payload);
      return;
    }

    await onUpdate({
      id: initialConfig.id,
      ...payload,
    });
  };

  return (
    <form className="shift-automation-form" onSubmit={handleSubmit}>
      {validationError && (
        <div className="period-form-message error" role="alert">
          {validationError}
        </div>
      )}

      <div className="automation-toggle-row">
        <div>
          <strong>Tự động áp dụng cấu hình</strong>
          <p>
            Khi bật, cấu hình này sẽ được dùng để sinh ca cho kỳ xếp ca mới.
          </p>
        </div>

        <label className="switch">
          <input
            type="checkbox"
            checked={values.enabled}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                enabled: event.target.checked,
              }))
            }
            disabled={isSubmitting}
          />
          <span className="switch-slider" />
        </label>
      </div>

      <div className="shift-automation-fields">
        <div className="field field-span-2">
          <label htmlFor="automation-shift-name">Tên loại ca</label>
          <input
            id="automation-shift-name"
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
          <label htmlFor="automation-start-time">Giờ bắt đầu</label>
          <input
            id="automation-start-time"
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
          <label htmlFor="automation-end-time">Giờ kết thúc</label>
          <input
            id="automation-end-time"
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
          <label htmlFor="automation-required-workers">Số người cần</label>
          <input
            id="automation-required-workers"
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
          <label htmlFor="automation-sort-order">Thứ tự</label>
          <input
            id="automation-sort-order"
            type="number"
            min={0}
            step={1}
            value={values.sort_order}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                sort_order: Number(event.target.value),
              }))
            }
            disabled={isSubmitting}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="automation-min-male">Mục tiêu Nam</label>
          <input
            id="automation-min-male"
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
          <label htmlFor="automation-min-female">Mục tiêu Nữ</label>
          <input
            id="automation-min-female"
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

        <div className="field field-span-2">
          <label>Ngày áp dụng</label>
          <div className="weekday-picker">
            {WEEKDAYS.map((weekday) => {
              const active = values.weekdays.includes(weekday.value);

              return (
                <button
                  key={weekday.value}
                  type="button"
                  className={`weekday-button ${active ? "active" : ""}`}
                  onClick={() => toggleWeekday(weekday.value)}
                  disabled={isSubmitting}
                >
                  {weekday.label}
                </button>
              );
            })}
          </div>
          <span className="field-help">
            Mặc định áp dụng cả 7 ngày. Bạn có thể giới hạn từng loại ca theo
            ngày.
          </span>
        </div>
      </div>

      <div className="shift-gender-note">
        Khi kỳ mới được tạo, hệ thống dùng các cấu hình đang bật để sinh ca. Có
        thể đặt 1 người/ca và Nam hoặc Nữ bằng 0. Đây là mục tiêu để scheduler
        tối ưu, không phải điều kiện bắt buộc để duyệt lịch.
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
            : initialConfig
              ? "Lưu cấu hình"
              : "Thêm cấu hình"}
        </button>
      </div>
    </form>
  );
}
