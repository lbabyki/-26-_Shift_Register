import { useState, type FormEvent } from "react";

import type {
  PeriodAutomationConfig,
  UpdatePeriodAutomationConfigInput,
} from "./types";

type PeriodAutomationFormProps = {
  config: PeriodAutomationConfig;
  isSubmitting: boolean;

  onCancel: () => void;

  onSubmit: (input: UpdatePeriodAutomationConfigInput) => Promise<void>;
};

export function PeriodAutomationForm({
  config,
  isSubmitting,
  onCancel,
  onSubmit,
}: PeriodAutomationFormProps) {
  const [enabled, setEnabled] = useState(config.auto_create_enabled);

  const [createDays, setCreateDays] = useState(config.create_days_before_start);

  const [deadlineDays, setDeadlineDays] = useState(
    config.deadline_days_before_start,
  );

  const [deadlineTime, setDeadlineTime] = useState(
    config.deadline_time.slice(0, 5),
  );

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (createDays < 1 || createDays > 28) {
      setErrorMessage(
        "Số ngày tạo kỳ trước phải nằm trong khoảng 1 đến 28 ngày.",
      );

      return;
    }

    if (deadlineDays < 0) {
      setErrorMessage("Số ngày deadline không được nhỏ hơn 0.");

      return;
    }

    if (deadlineDays >= createDays) {
      setErrorMessage("Deadline phải sau thời điểm hệ thống tự tạo kỳ.");

      return;
    }

    if (!deadlineTime) {
      setErrorMessage("Vui lòng chọn giờ deadline.");

      return;
    }

    setErrorMessage(null);

    await onSubmit({
      auto_create_enabled: enabled,
      create_days_before_start: createDays,
      deadline_days_before_start: deadlineDays,
      deadline_time: deadlineTime,
    });
  };

  return (
    <form className="automation-form" onSubmit={handleSubmit}>
      {errorMessage && (
        <div className="period-form-message error" role="alert">
          {errorMessage}
        </div>
      )}

      <div className="automation-toggle-row">
        <div>
          <strong>Tự động tạo kỳ hàng tuần</strong>

          <p>
            Khi bật, hệ thống sẽ tự tạo kỳ mới theo chu kỳ Thứ 2 → Chủ nhật.
          </p>
        </div>

        <label className="switch">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
            disabled={isSubmitting}
          />

          <span className="switch-slider" />
        </label>
      </div>

      <div className={`automation-fields ${!enabled ? "disabled" : ""}`}>
        <div className="field">
          <label htmlFor="auto-create-days">Tạo kỳ trước</label>

          <div className="number-input-unit">
            <input
              id="auto-create-days"
              type="number"
              min={1}
              max={28}
              step={1}
              value={createDays}
              onChange={(event) => setCreateDays(Number(event.target.value))}
              disabled={isSubmitting || !enabled}
              required
            />

            <span>ngày</span>
          </div>

          <span className="field-help">
            Ví dụ: 7 ngày trước Thứ 2 của tuần làm việc.
          </span>
        </div>

        <div className="field">
          <label htmlFor="auto-deadline-days">Deadline trước kỳ</label>

          <div className="number-input-unit">
            <input
              id="auto-deadline-days"
              type="number"
              min={0}
              max={27}
              step={1}
              value={deadlineDays}
              onChange={(event) => setDeadlineDays(Number(event.target.value))}
              disabled={isSubmitting || !enabled}
              required
            />

            <span>ngày</span>
          </div>

          <span className="field-help">
            Số ngày trước ngày bắt đầu kỳ mà đăng ký sẽ đóng.
          </span>
        </div>

        <div className="field field-span-2">
          <label htmlFor="auto-deadline-time">Giờ deadline</label>

          <input
            id="auto-deadline-time"
            type="time"
            value={deadlineTime}
            onChange={(event) => setDeadlineTime(event.target.value)}
            disabled={isSubmitting || !enabled}
            required
          />

          <span className="field-help">
            Múi giờ hệ thống: Asia/Ho_Chi_Minh.
          </span>
        </div>
      </div>

      <div className="automation-preview">
        <strong>Ví dụ cấu hình hiện tại</strong>

        <p>
          Hệ thống tạo kỳ <strong>{createDays} ngày</strong> trước ngày bắt đầu.
          Người dùng được đăng ký đến{" "}
          <strong>{deadlineDays} ngày trước kỳ</strong> lúc{" "}
          <strong>{deadlineTime}</strong>.
        </p>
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
          {isSubmitting ? "Đang lưu..." : "Lưu cấu hình"}
        </button>
      </div>
    </form>
  );
}
