import { useCallback, useEffect, useMemo, useState } from "react";

import {
  approveShiftCoverRequest,
  listAdminShiftCoverRequests,
  rejectShiftCoverRequest,
} from "../../features/shift-cover/shift-cover-api";
import type {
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
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

function displayName(user: {
  full_name: string | null;
  email: string;
}): string {
  return user.full_name?.trim() || user.email;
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

export function ShiftCoverPage() {
  const [requests, setRequests] = useState<ShiftCoverRequest[]>([]);
  const [filter, setFilter] = useState<"PENDING" | "ALL">("PENDING");
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      setRequests(await listAdminShiftCoverRequests());
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể tải yêu cầu thay ca.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const pendingCount = useMemo(
    () => requests.filter((request) => request.status === "PENDING").length,
    [requests],
  );

  const visibleRequests = useMemo(
    () =>
      filter === "PENDING"
        ? requests.filter((request) => request.status === "PENDING")
        : requests,
    [filter, requests],
  );

  const handleApprove = async (request: ShiftCoverRequest) => {
    const confirmed = window.confirm(
      `Duyệt ${displayName(request.requested_user)} nhận thay ca ${request.assignment.shift_name} của ${displayName(request.requester_user)}?\n\nLịch PUBLISHED sẽ được cập nhật ngay.`,
    );
    if (!confirmed) return;

    const adminNote = window.prompt("Ghi chú duyệt (không bắt buộc)", "");
    if (adminNote === null) return;

    setPendingId(request.id);
    setMessage(null);
    setErrorMessage(null);

    try {
      await approveShiftCoverRequest(request.id, adminNote);
      setRequests((current) =>
        current.map((item) =>
          item.id === request.id
            ? {
                ...item,
                status: "APPROVED",
                admin_note: adminNote.trim() || null,
                approved_at: new Date().toISOString(),
              }
            : item,
        ),
      );
      setMessage(
        `Đã duyệt. ${displayName(request.requested_user)} đã nhận thay ca ${request.assignment.shift_name}.`,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể duyệt yêu cầu thay ca.",
      );
    } finally {
      setPendingId(null);
    }
  };

  const handleReject = async (request: ShiftCoverRequest) => {
    const adminNote = window.prompt("Lý do từ chối", "");
    if (adminNote === null) return;

    setPendingId(request.id);
    setMessage(null);
    setErrorMessage(null);

    try {
      await rejectShiftCoverRequest(request.id, adminNote);
      setRequests((current) =>
        current.map((item) =>
          item.id === request.id
            ? {
                ...item,
                status: "REJECTED",
                admin_note: adminNote.trim() || null,
                rejected_at: new Date().toISOString(),
              }
            : item,
        ),
      );
      setMessage("Đã từ chối yêu cầu thay ca.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể từ chối yêu cầu thay ca.",
      );
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div className="page shift-cover-page admin-shift-cover-page">
      <div className="page-header shift-cover-page-header">
        <div>
          <p className="page-kicker">Lịch làm</p>
          <h1>Yêu cầu thay ca</h1>
          <p>
            Nhân viên chỉ được chuyển ca cho đồng nghiệp sau khi Admin duyệt tại
            đây.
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

      <section className="shift-cover-admin-toolbar">
        <button
          type="button"
          className={filter === "PENDING" ? "active" : ""}
          onClick={() => setFilter("PENDING")}
        >
          Chờ duyệt <span>{pendingCount}</span>
        </button>
        <button
          type="button"
          className={filter === "ALL" ? "active" : ""}
          onClick={() => setFilter("ALL")}
        >
          Tất cả <span>{requests.length}</span>
        </button>
      </section>

      {loading ? (
        <section className="content-card">
          <div className="loading-copy">
            <h2>Đang tải yêu cầu thay ca</h2>
            <div className="loading-bar" />
          </div>
        </section>
      ) : visibleRequests.length === 0 ? (
        <section className="content-card empty-state">
          <h2>
            {filter === "PENDING"
              ? "Không còn yêu cầu chờ duyệt"
              : "Chưa có yêu cầu thay ca"}
          </h2>
          <p>Yêu cầu mới từ nhân viên sẽ xuất hiện tại đây.</p>
        </section>
      ) : (
        <div className="shift-cover-admin-list">
          {visibleRequests.map((request) => (
            <article
              key={request.id}
              className="content-card shift-cover-admin-request"
            >
              <div className="shift-cover-request-head">
                <span
                  className={`shift-cover-status status-${request.status.toLowerCase()}`}
                >
                  {statusLabel(request.status)}
                </span>
                <small>
                  {new Date(request.created_at).toLocaleString("vi-VN")}
                </small>
              </div>

              <div className="shift-cover-admin-people">
                <div>
                  <span>Người gửi yêu cầu</span>
                  <strong>{displayName(request.requester_user)}</strong>
                  <small>{request.requester_user.email}</small>
                </div>
                <div className="shift-cover-transfer-arrow">→</div>
                <div>
                  <span>Người được nhờ thay</span>
                  <strong>{displayName(request.requested_user)}</strong>
                  <small>{request.requested_user.email}</small>
                </div>
              </div>

              <div className="shift-cover-admin-shift">
                <div>
                  <span>Ca</span>
                  <strong>{request.assignment.shift_name}</strong>
                </div>
                <div>
                  <span>Ngày</span>
                  <strong>{formatDate(request.assignment.shift_date)}</strong>
                </div>
                <div>
                  <span>Thời gian</span>
                  <strong>
                    {formatTime(request.assignment.start_time)} -{" "}
                    {formatTime(request.assignment.end_time)}
                  </strong>
                </div>
              </div>

              {request.requester_note && (
                <div className="shift-cover-note-box">
                  <span>Ghi chú từ nhân viên</span>
                  <p>{request.requester_note}</p>
                </div>
              )}

              {request.admin_note && request.status !== "PENDING" && (
                <div className="shift-cover-note-box admin">
                  <span>Ghi chú Admin</span>
                  <p>{request.admin_note}</p>
                </div>
              )}

              {request.status === "PENDING" && (
                <div className="shift-cover-admin-actions">
                  <button
                    type="button"
                    className="ghost-button danger"
                    disabled={pendingId === request.id}
                    onClick={() => void handleReject(request)}
                  >
                    Từ chối
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={pendingId === request.id}
                    onClick={() => void handleApprove(request)}
                  >
                    {pendingId === request.id
                      ? "Đang xử lý..."
                      : "Duyệt yêu cầu"}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
