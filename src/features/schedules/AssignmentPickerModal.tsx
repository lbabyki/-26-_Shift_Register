import { memo, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import type {
  AppGender,
  ScheduleAssignmentCandidate,
  ScheduleShiftOverview,
} from "./types";

type AssignmentPickerModalProps = {
  shift: ScheduleShiftOverview;
  preferredGender: AppGender | null;
  candidates: ScheduleAssignmentCandidate[];
  isLoading: boolean;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onAssign: (candidate: ScheduleAssignmentCandidate) => Promise<void>;
};

function formatTime(value: string): string {
  return value.slice(0, 5);
}

function formatDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);

  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

function genderLabel(gender: AppGender | null): string {
  if (gender === "MALE") return "Ưu tiên Nam";
  if (gender === "FEMALE") return "Ưu tiên Nữ";
  return "Linh hoạt";
}

export const AssignmentPickerModal = memo(function AssignmentPickerModal({
  shift,
  preferredGender,
  candidates,
  isLoading,
  isSubmitting,
  errorMessage,
  onClose,
  onAssign,
}: AssignmentPickerModalProps) {
  const [query, setQuery] = useState("");

  const filteredCandidates = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("vi");
    if (!normalized) return candidates;

    return candidates.filter((candidate) =>
      `${candidate.display_name} ${candidate.email}`
        .toLocaleLowerCase("vi")
        .includes(normalized),
    );
  }, [candidates, query]);

  const candidateSummary = useMemo(() => {
    const registeredCount = candidates.filter(
      (candidate) => candidate.registered_for_shift,
    ).length;

    const matchingPreferenceCount = candidates.filter(
      (candidate) => candidate.gender_preference_match,
    ).length;

    return {
      total: candidates.length,
      registeredCount,
      overrideCount: Math.max(candidates.length - registeredCount, 0),
      matchingPreferenceCount,
    };
  }, [candidates]);

  return createPortal(
    <div
      className="schedule-modal-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        className="schedule-assignment-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="assignment-modal-title"
      >
        <div className="schedule-assignment-modal-header">
          <div>
            <span className="schedule-modal-eyebrow">Phân công thủ công</span>
            <h2 id="assignment-modal-title">{shift.name}</h2>
            <p>
              {formatDate(shift.shift_date)} · {formatTime(shift.start_time)} -{" "}
              {formatTime(shift.end_time)}
            </p>
          </div>

          <button
            type="button"
            className="schedule-modal-close"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng"
          >
            ×
          </button>
        </div>

        <div className="schedule-required-slot-banner">
          <span>Vị trí đang chọn</span>
          <strong>{genderLabel(preferredGender)}</strong>
          <small>
            Giới tính ở đây chỉ là ưu tiên. Hệ thống vẫn cho phép chọn người
            khác giới nếu cần; hard constraint vẫn là ACTIVE, giới hạn ca và
            không trùng giờ.
          </small>
        </div>

        <div className="schedule-candidate-summary-grid">
          <div>
            <span>Ứng viên</span>
            <strong>{candidateSummary.total}</strong>
          </div>
          <div>
            <span>Đã đăng ký ca</span>
            <strong>{candidateSummary.registeredCount}</strong>
          </div>
          <div>
            <span>Admin giao phó</span>
            <strong>{candidateSummary.overrideCount}</strong>
          </div>
          <div>
            <span>Khớp ưu tiên</span>
            <strong>{candidateSummary.matchingPreferenceCount}</strong>
          </div>
        </div>

        <div className="schedule-candidate-search">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên hoặc email..."
            autoFocus
          />
        </div>

        {errorMessage && (
          <div className="period-form-message error" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="schedule-candidate-list">
          {isLoading ? (
            <div className="schedule-candidate-state">
              Đang tải nhân viên...
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="schedule-candidate-state">
              Không có nhân viên đáp ứng các giới hạn hiện tại.
            </div>
          ) : (
            filteredCandidates.map((candidate) => {
              const remainingWeek = Math.max(
                candidate.max_shifts_per_week - candidate.week_assigned_count,
                0,
              );
              const remainingDay = Math.max(
                candidate.max_shifts_per_day - candidate.day_assigned_count,
                0,
              );

              return (
                <button
                  key={candidate.id}
                  type="button"
                  className="schedule-candidate-item"
                  disabled={isSubmitting}
                  onClick={() => void onAssign(candidate)}
                >
                  <div className="schedule-candidate-avatar">
                    {(candidate.display_name[0] ?? "U").toUpperCase()}
                  </div>

                  <div className="schedule-candidate-main">
                    <div className="schedule-candidate-name-row">
                      <strong>{candidate.display_name}</strong>

                      <span
                        className={`candidate-registration-badge ${
                          candidate.registered_for_shift
                            ? "registered"
                            : "override"
                        }`}
                      >
                        {candidate.registered_for_shift
                          ? "Đã đăng ký ca"
                          : "Admin giao phó"}
                      </span>
                    </div>

                    <span>{candidate.email}</span>

                    <div className="schedule-candidate-quick-tags">
                      <span>
                        {candidate.gender === "MALE"
                          ? "Nam"
                          : candidate.gender === "FEMALE"
                            ? "Nữ"
                            : "Chưa cập nhật giới tính"}
                      </span>
                      <span>Điểm ưu tiên {candidate.priority_score}</span>
                      {preferredGender && !candidate.gender_preference_match ? (
                        <span>Khác giới tính ưu tiên</span>
                      ) : (
                        <span>Khớp giới tính ưu tiên</span>
                      )}
                    </div>

                    <div className="schedule-candidate-metrics">
                      <div>
                        <span>Ca tuần</span>
                        <strong>
                          {candidate.week_assigned_count}/
                          {candidate.max_shifts_per_week}
                        </strong>
                        <small>Còn {remainingWeek}</small>
                      </div>
                      <div>
                        <span>Ca ngày</span>
                        <strong>
                          {candidate.day_assigned_count}/
                          {candidate.max_shifts_per_day}
                        </strong>
                        <small>Còn {remainingDay}</small>
                      </div>
                      <div>
                        <span>Availability</span>
                        <strong>{candidate.available_shift_count}</strong>
                        <small>ca đã đăng ký</small>
                      </div>
                    </div>
                  </div>

                  <span className="schedule-candidate-add">+ Giao ca</span>
                </button>
              );
            })
          )}
        </div>

        <div className="schedule-override-note">
          <strong>Thứ tự ưu tiên:</strong> đã đăng ký ca → phù hợp giới tính ưu
          tiên → tải tuần/ngày thấp → ít cơ hội ca khác hơn. Admin vẫn có thể
          override availability khi cần.
        </div>
      </div>
    </div>,
    document.body,
  );
});
