import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import {
  cancelShiftCoverRequest,
  createShiftCoverRequest,
  listMyShiftCoverAssignments,
  listMyShiftCoverRequests,
  listShiftCoverCandidates,
} from "../../features/shift-cover/shift-cover-api";
import type {
  ShiftCoverAssignmentOption,
  ShiftCoverCandidate,
  ShiftCoverRequest,
  ShiftCoverStatus,
} from "../../features/shift-cover/types";

function formatTime(value: string): string {
  return value.slice(0, 5);
}

function formatDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(year, month - 1, day));
}

function statusLabel(status: ShiftCoverStatus): string {
  switch (status) {
    case "PENDING":
      return "Chờ Admin duyệt";
    case "APPROVED":
      return "Đã duyệt";
    case "REJECTED":
      return "Đã từ chối";
    case "CANCELLED":
      return "Đã hủy";
    default:
      return status;
  }
}

function displayName(user: { full_name: string | null; email: string }): string {
  return user.full_name?.trim() || user.email;
}

export function ShiftCoverPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedAssignmentId = searchParams.get("assignment") ?? "";

  const [assignments, setAssignments] = useState<ShiftCoverAssignmentOption[]>([]);
  const [requests, setRequests] = useState<ShiftCoverRequest[]>([]);
  const [candidates, setCandidates] = useState<ShiftCoverCandidate[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState("");
  const [selectedCandidateId, setSelectedCandidateId] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadBaseData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      const [assignmentData, requestData] = await Promise.all([
        listMyShiftCoverAssignments(),
        listMyShiftCoverRequests(),
      ]);

      setAssignments(assignmentData);
      setRequests(requestData);

      const preferred = assignmentData.find(
        (item) => item.assignment_id === requestedAssignmentId,
      );
      const firstAvailable = assignmentData.find(
        (item) => !item.has_pending_request,
      );

      setSelectedAssignmentId((current) => {
        if (current && assignmentData.some((item) => item.assignment_id === current)) {
          return current;
        }
        return preferred?.assignment_id ?? firstAvailable?.assignment_id ?? assignmentData[0]?.assignment_id ?? "";
      });
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể tải dữ liệu thay ca.",
      );
    } finally {
      setLoading(false);
    }
  }, [requestedAssignmentId]);

  useEffect(() => {
    void loadBaseData();
  }, [loadBaseData]);

  const selectedAssignment = useMemo(
    () =>
      assignments.find((item) => item.assignment_id === selectedAssignmentId) ??
      null,
    [assignments, selectedAssignmentId],
  );

  useEffect(() => {
    if (!selectedAssignmentId || selectedAssignment?.has_pending_request) {
      setCandidates([]);
      setSelectedCandidateId("");
      return;
    }

    let mounted = true;
    setLoadingCandidates(true);
    setErrorMessage(null);

    listShiftCoverCandidates(selectedAssignmentId)
      .then((data) => {
        if (!mounted) return;
        setCandidates(data);
        setSelectedCandidateId((current) =>
          data.some((item) => item.id === current) ? current : data[0]?.id ?? "",
        );
      })
      .catch((error) => {
        if (!mounted) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách đồng nghiệp.",
        );
      })
      .finally(() => {
        if (mounted) setLoadingCandidates(false);
      });

    return () => {
      mounted = false;
    };
  }, [selectedAssignmentId, selectedAssignment?.has_pending_request]);

  const handleAssignmentChange = (assignmentId: string) => {
    setSelectedAssignmentId(assignmentId);
    setSelectedCandidateId("");
    setCandidates([]);
    setMessage(null);
    setErrorMessage(null);
    setSearchParams({ assignment: assignmentId }, { replace: true });
  };

  const handleSubmit = async () => {
    if (!selectedAssignmentId || !selectedCandidateId) return;

    setSubmitting(true);
    setMessage(null);
    setErrorMessage(null);

    try {
      const requestId = await createShiftCoverRequest(
        selectedAssignmentId,
        selectedCandidateId,
        note,
      );

      const candidate = candidates.find((item) => item.id === selectedCandidateId);
      const assignment = assignments.find(
        (item) => item.assignment_id === selectedAssignmentId,
      );

      if (candidate && assignment) {
        const optimisticRequest: ShiftCoverRequest = {
          id: requestId,
          status: "PENDING",
          requester_note: note.trim() || null,
          admin_note: null,
          created_at: new Date().toISOString(),
          approved_at: null,
          rejected_at: null,
          cancelled_at: null,
          requester_user: {
            id: "self",
            full_name: null,
            email: "Bạn",
          },
          requested_user: {
            id: candidate.id,
            full_name: candidate.full_name,
            email: candidate.email,
          },
          assignment: {
            id: assignment.assignment_id,
            shift_id: assignment.shift_id,
            shift_date: assignment.shift_date,
            shift_name: assignment.shift_name,
            start_time: assignment.start_time,
            end_time: assignment.end_time,
          },
        };

        setRequests((current) => [optimisticRequest, ...current]);
        setAssignments((current) =>
          current.map((item) =>
            item.assignment_id === selectedAssignmentId
              ? {
                  ...item,
                  has_pending_request: true,
                  pending_request_id: requestId,
                }
              : item,
          ),
        );
      }

      setCandidates([]);
      setSelectedCandidateId("");
      setNote("");
      setMessage(
        "Đã gửi yêu cầu thay ca. Lịch chỉ được chuyển sang đồng nghiệp sau khi Admin duyệt.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể gửi yêu cầu thay ca.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (requestId: string) => {
    const confirmed = window.confirm("Hủy yêu cầu thay ca này?");
    if (!confirmed) return;

    setSubmitting(true);
    setMessage(null);
    setErrorMessage(null);

    try {
      await cancelShiftCoverRequest(requestId);

      const cancelledRequest = requests.find((item) => item.id === requestId);

      setRequests((current) =>
        current.map((item) =>
          item.id === requestId
            ? {
                ...item,
                status: "CANCELLED",
                cancelled_at: new Date().toISOString(),
              }
            : item,
        ),
      );

      if (cancelledRequest) {
        setAssignments((current) =>
          current.map((item) =>
            item.assignment_id === cancelledRequest.assignment.id
              ? {
                  ...item,
                  has_pending_request: false,
                  pending_request_id: null,
                }
              : item,
          ),
        );
      }

      setMessage("Đã hủy yêu cầu thay ca.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể hủy yêu cầu thay ca.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page shift-cover-page">
      <div className="page-header shift-cover-page-header">
        <div>
          <p className="page-kicker">Lịch làm</p>
          <h1>Nhờ đồng nghiệp thay ca</h1>
          <p>
            Chọn ca của bạn, chọn đồng nghiệp có thể nhận thay và gửi Admin duyệt.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="period-form-message error" role="alert">
          {errorMessage}
        </div>
      )}

      {message && (
        <div className="period-form-message success" role="status">
          {message}
        </div>
      )}

      <div className="shift-cover-user-layout">
        <section className="content-card shift-cover-create-card">
          <div className="shift-cover-step-heading">
            <span>1</span>
            <div>
              <h2>Chọn ca cần người thay</h2>
              <p>Chỉ hiển thị ca của bạn trong lịch đã publish.</p>
            </div>
          </div>

          {loading ? (
            <div className="loading-copy">
              <div className="loading-bar" />
            </div>
          ) : assignments.length === 0 ? (
            <div className="empty-state compact">
              <h2>Chưa có ca để tạo yêu cầu</h2>
              <p>Bạn cần có ca trong lịch đã publish trước.</p>
            </div>
          ) : (
            <>
              <div className="shift-cover-assignment-list">
                {assignments.map((assignment) => {
                  const selected = assignment.assignment_id === selectedAssignmentId;

                  return (
                    <button
                      key={assignment.assignment_id}
                      type="button"
                      className={`shift-cover-assignment-card ${selected ? "selected" : ""}`}
                      onClick={() => handleAssignmentChange(assignment.assignment_id)}
                    >
                      <div className="shift-cover-date-box">
                        <strong>{formatDate(assignment.shift_date)}</strong>
                      </div>
                      <div className="shift-cover-assignment-main">
                        <strong>{assignment.shift_name}</strong>
                        <span>
                          {formatTime(assignment.start_time)} - {formatTime(assignment.end_time)}
                        </span>
                      </div>
                      {assignment.has_pending_request ? (
                        <span className="shift-cover-pending-pill">Đang chờ duyệt</span>
                      ) : (
                        <span className="shift-cover-select-pill">
                          {selected ? "Đã chọn" : "Chọn"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedAssignment && (
                <>
                  <div className="shift-cover-step-heading second">
                    <span>2</span>
                    <div>
                      <h2>Chọn đồng nghiệp thay ca</h2>
                      <p>
                        Ưu tiên người đã đăng ký ca, còn quota và ít ca hơn.
                      </p>
                    </div>
                  </div>

                  {selectedAssignment.has_pending_request ? (
                    <div className="shift-cover-pending-note">
                      Ca này đã có một yêu cầu đang chờ Admin duyệt. Hãy hủy yêu cầu cũ trước nếu muốn chọn người khác.
                    </div>
                  ) : loadingCandidates ? (
                    <div className="loading-copy">
                      <div className="loading-bar" />
                    </div>
                  ) : candidates.length === 0 ? (
                    <div className="shift-cover-empty-candidates">
                      Hiện chưa có đồng nghiệp đáp ứng giới hạn ca và thời gian cho ca này.
                    </div>
                  ) : (
                    <div className="shift-cover-candidate-list">
                      {candidates.map((candidate) => {
                        const selected = candidate.id === selectedCandidateId;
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
                            className={`shift-cover-candidate-card ${selected ? "selected" : ""}`}
                            onClick={() => setSelectedCandidateId(candidate.id)}
                          >
                            <span className={`shift-cover-radio ${selected ? "selected" : ""}`} />
                            <div className="shift-cover-candidate-avatar">
                              {(candidate.display_name[0] ?? "U").toUpperCase()}
                            </div>
                            <div className="shift-cover-candidate-main">
                              <div className="shift-cover-candidate-title">
                                <strong>{candidate.display_name}</strong>
                                <span>
                                  {candidate.gender === "MALE"
                                    ? "Nam"
                                    : candidate.gender === "FEMALE"
                                      ? "Nữ"
                                      : "Chưa rõ"}
                                </span>
                              </div>
                              <small>{candidate.email}</small>
                              <div className="shift-cover-candidate-tags">
                                <span className={candidate.registered_for_shift ? "good" : "neutral"}>
                                  {candidate.registered_for_shift
                                    ? "Đã đăng ký ca"
                                    : "Admin có thể giao phó"}
                                </span>
                                <span>Tuần {candidate.week_assigned_count}/{candidate.max_shifts_per_week} · còn {remainingWeek}</span>
                                <span>Ngày {candidate.day_assigned_count}/{candidate.max_shifts_per_day} · còn {remainingDay}</span>
                              </div>
                            </div>
                            <span className="shift-cover-score">
                              <strong>{candidate.priority_score}</strong>
                              <small>điểm</small>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="shift-cover-step-heading third">
                    <span>3</span>
                    <div>
                      <h2>Gửi Admin duyệt</h2>
                      <p>Lịch chưa thay đổi cho đến khi Admin bấm duyệt.</p>
                    </div>
                  </div>

                  <label className="field shift-cover-note-field">
                    <span>Ghi chú (không bắt buộc)</span>
                    <textarea
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      rows={4}
                      maxLength={300}
                      placeholder="Ví dụ: mình bận học buổi chiều, nhờ bạn hỗ trợ thay ca giúp mình."
                    />
                  </label>

                  <div className="shift-cover-sticky-action">
                    <div>
                      <span>Yêu cầu sẽ gửi tới Admin</span>
                      <strong>
                        {selectedCandidateId
                          ? `Người thay: ${candidates.find((item) => item.id === selectedCandidateId)?.display_name ?? "Đã chọn"}`
                          : "Chưa chọn đồng nghiệp"}
                      </strong>
                    </div>
                    <button
                      type="button"
                      className="primary-button"
                      disabled={
                        submitting ||
                        selectedAssignment.has_pending_request ||
                        !selectedCandidateId
                      }
                      onClick={() => void handleSubmit()}
                    >
                      {submitting ? "Đang gửi..." : "Gửi yêu cầu thay ca"}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </section>

        <section className="content-card shift-cover-history-card">
          <div className="content-card-header">
            <h2>Yêu cầu của bạn</h2>
            <p>Theo dõi trạng thái các yêu cầu đã gửi.</p>
          </div>

          {loading ? (
            <div className="loading-copy">
              <div className="loading-bar" />
            </div>
          ) : requests.length === 0 ? (
            <div className="empty-state compact">
              <h2>Chưa có yêu cầu nào</h2>
              <p>Yêu cầu mới sẽ xuất hiện tại đây.</p>
            </div>
          ) : (
            <div className="shift-cover-request-list">
              {requests.map((request) => (
                <article key={request.id} className="shift-cover-request-card">
                  <div className="shift-cover-request-head">
                    <span className={`shift-cover-status status-${request.status.toLowerCase()}`}>
                      {statusLabel(request.status)}
                    </span>
                    <small>{new Date(request.created_at).toLocaleString("vi-VN")}</small>
                  </div>

                  <div className="shift-cover-request-shift">
                    <strong>{request.assignment.shift_name}</strong>
                    <span>
                      {formatDate(request.assignment.shift_date)} · {formatTime(request.assignment.start_time)} - {formatTime(request.assignment.end_time)}
                    </span>
                  </div>

                  <div className="shift-cover-person-row">
                    <span>Người được nhờ thay</span>
                    <strong>{displayName(request.requested_user)}</strong>
                  </div>

                  {request.requester_note && (
                    <div className="shift-cover-note-box">
                      <span>Ghi chú</span>
                      <p>{request.requester_note}</p>
                    </div>
                  )}

                  {request.admin_note && (
                    <div className="shift-cover-note-box admin">
                      <span>Phản hồi Admin</span>
                      <p>{request.admin_note}</p>
                    </div>
                  )}

                  {request.status === "PENDING" && (
                    <button
                      type="button"
                      className="ghost-button"
                      disabled={submitting}
                      onClick={() => void handleCancel(request.id)}
                    >
                      Hủy yêu cầu
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
