import { useMemo, useState, type FormEvent } from "react";

type ReopenPeriodFormProps = {
  isSubmitting: boolean;

  onCancel: () => void;

  onSubmit: (deadline: string) => Promise<void>;
};

function toLocalDateTimeMin(): string {
  const date = new Date();

  // Không cho chọn ngay thời điểm hiện tại.
  date.setMinutes(date.getMinutes() + 1);

  const year = date.getFullYear();

  const month = String(date.getMonth() + 1).padStart(2, "0");

  const day = String(date.getDate()).padStart(2, "0");

  const hours = String(date.getHours()).padStart(2, "0");

  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${year}-${month}-${day}` + `T${hours}:${minutes}`;
}

export function ReopenPeriodForm({
  isSubmitting,
  onCancel,
  onSubmit,
}: ReopenPeriodFormProps) {
  const [registrationDeadline, setRegistrationDeadline] = useState("");

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const minDeadline = useMemo(() => toLocalDateTimeMin(), []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!registrationDeadline) {
      setErrorMessage("Vui lòng chọn deadline mới.");

      return;
    }

    const deadline = new Date(registrationDeadline);

    if (Number.isNaN(deadline.getTime())) {
      setErrorMessage("Deadline không hợp lệ.");

      return;
    }

    if (deadline.getTime() <= Date.now()) {
      setErrorMessage("Deadline mới phải nằm trong tương lai.");

      return;
    }

    setErrorMessage(null);

    await onSubmit(deadline.toISOString());
  };

  return (
    <form className="period-form-grid" onSubmit={handleSubmit}>
      {errorMessage && (
        <div className="period-form-message error" role="alert">
          {errorMessage}
        </div>
      )}

      <div className="field field-span-2">
        <label htmlFor="reopen-deadline">Deadline đăng ký mới</label>

        <input
          id="reopen-deadline"
          type="datetime-local"
          min={minDeadline}
          value={registrationDeadline}
          onChange={(event) => {
            setRegistrationDeadline(event.target.value);

            if (errorMessage) {
              setErrorMessage(null);
            }
          }}
          disabled={isSubmitting}
          required
        />

        <span className="field-help">
          Thành viên sẽ được đăng ký hoặc chỉnh sửa lịch cho tới thời điểm này.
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
          {isSubmitting ? "Đang mở..." : "Mở lại đăng ký"}
        </button>
      </div>
    </form>
  );
}
