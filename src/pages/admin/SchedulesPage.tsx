import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import "../../features/schedules/schedule-tabs.css";

import { AssignmentPickerModal } from "../../features/schedules/AssignmentPickerModal";
import { ScheduleImageExportButton } from "../../features/schedules/ScheduleImageExportButton";
import { ScheduleMemberSummaryTable } from "../../features/schedules/ScheduleMemberSummaryTable";
import { ScheduleRegistrationOverview } from "../../features/schedules/ScheduleRegistrationOverview";
import { ScheduleSpreadsheet } from "../../features/schedules/ScheduleSpreadsheet";
import { WeekendWorkloadPanel } from "../../features/schedules/WeekendWorkloadPanel";
import {
  approveSchedule,
  assignUserToShift,
  discardDraftSchedule,
  generateSchedule,
  getMonthlyWorkloadSummary,
  getScheduleMemberSummary,
  getScheduleOverview,
  getScheduleRegistrationOverview,
  listScheduleAssignmentCandidates,
  listSchedulePeriods,
  publishSchedule,
  removeScheduleAssignment,
} from "../../features/schedules/schedule-api";
import type {
  AppGender,
  MonthlyWorkloadSummary,
  ScheduleAssignment,
  ScheduleAssignmentCandidate,
  ScheduleMemberSummary,
  ScheduleOverview,
  SchedulePeriod,
  ScheduleRegistrationMember,
  ScheduleShiftOverview,
} from "../../features/schedules/types";

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDateRange(startDate: string, endDate: string): string {
  const formatter = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  return `${formatter.format(parseDateOnly(startDate))} - ${formatter.format(
    parseDateOnly(endDate),
  )}`;
}

function formatDateTime(value: string | null): string {
  if (!value) return "--";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getPeriodStatusLabel(status: SchedulePeriod["status"]): string {
  switch (status) {
    case "OPEN":
      return "Đang mở đăng ký";
    case "REGISTRATION_CLOSED":
      return "Đã đóng - chờ sinh lịch";
    case "GENERATING":
      return "Đang sinh lịch";
    case "DRAFT":
      return "Lịch nháp";
    case "APPROVED":
      return "Đã duyệt";
    case "PUBLISHED":
      return "Đã publish";
    default:
      return status;
  }
}

function isShiftAtTarget(shift: ScheduleShiftOverview): boolean {
  return (
    shift.assigned_total >= shift.required_workers &&
    shift.assigned_male >= shift.min_male &&
    shift.assigned_female >= shift.min_female
  );
}

type AssignmentTarget = {
  shift: ScheduleShiftOverview;
  preferredGender: AppGender | null;
};

type SchedulePageTab = "schedule" | "registrations" | "weekend";

function addAssignmentToOverview(
  overview: ScheduleOverview,
  shiftId: string,
  assignment: ScheduleAssignment,
): ScheduleOverview {
  return {
    ...overview,
    shifts: overview.shifts.map((shift) => {
      if (shift.id !== shiftId) return shift;

      return {
        ...shift,
        assigned_total: shift.assigned_total + 1,
        assigned_male:
          shift.assigned_male + (assignment.gender === "MALE" ? 1 : 0),
        assigned_female:
          shift.assigned_female + (assignment.gender === "FEMALE" ? 1 : 0),
        assignments: [...shift.assignments, assignment],
      };
    }),
  };
}

function removeAssignmentFromOverview(
  overview: ScheduleOverview,
  assignmentId: string,
): ScheduleOverview {
  return {
    ...overview,
    shifts: overview.shifts.map((shift) => {
      const assignment = shift.assignments.find(
        (item) => item.id === assignmentId,
      );

      if (!assignment) return shift;

      return {
        ...shift,
        assigned_total: Math.max(shift.assigned_total - 1, 0),
        assigned_male: Math.max(
          shift.assigned_male - (assignment.gender === "MALE" ? 1 : 0),
          0,
        ),
        assigned_female: Math.max(
          shift.assigned_female - (assignment.gender === "FEMALE" ? 1 : 0),
          0,
        ),
        assignments: shift.assignments.filter(
          (item) => item.id !== assignmentId,
        ),
      };
    }),
  };
}

export function SchedulesPage() {
  const [periods, setPeriods] = useState<SchedulePeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState("");

  const [overview, setOverview] = useState<ScheduleOverview | null>(null);

  const [memberSummary, setMemberSummary] = useState<ScheduleMemberSummary[]>(
    [],
  );

  const [activeTab, setActiveTab] = useState<SchedulePageTab>("schedule");

  const [registrationMembers, setRegistrationMembers] = useState<
    ScheduleRegistrationMember[]
  >([]);

  const [monthlyWorkload, setMonthlyWorkload] = useState<
    MonthlyWorkloadSummary[]
  >([]);

  const [monthlyReference, setMonthlyReference] = useState("");

  const [assignmentTarget, setAssignmentTarget] =
    useState<AssignmentTarget | null>(null);

  const [candidates, setCandidates] = useState<ScheduleAssignmentCandidate[]>(
    [],
  );

  const [isLoadingPeriods, setIsLoadingPeriods] = useState(true);

  const [isLoadingOverview, setIsLoadingOverview] = useState(true);

  const [isLoadingRegistrations, setIsLoadingRegistrations] = useState(false);

  const [isLoadingMonthlyWorkload, setIsLoadingMonthlyWorkload] =
    useState(false);

  const [isLoadingCandidates, setIsLoadingCandidates] = useState(false);

  const [isWorkflowRunning, setIsWorkflowRunning] = useState(false);

  const [pendingShiftId, setPendingShiftId] = useState<string | null>(null);

  const [pendingAssignmentId, setPendingAssignmentId] = useState<string | null>(
    null,
  );

  const [candidateError, setCandidateError] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const selectedPeriod = useMemo(
    () => periods.find((period) => period.id === selectedPeriodId) ?? null,
    [periods, selectedPeriodId],
  );

  const targetMetShiftCount = useMemo(
    () => overview?.shifts.filter(isShiftAtTarget).length ?? 0,
    [overview?.shifts],
  );

  const warningShiftCount = useMemo(
    () =>
      overview?.shifts.filter((shift) => !isShiftAtTarget(shift)).length ?? 0,
    [overview?.shifts],
  );

  const totalAssignments = useMemo(
    () =>
      overview?.shifts.reduce(
        (total, shift) => total + shift.assigned_total,
        0,
      ) ?? 0,
    [overview?.shifts],
  );

  const missingSundayMemberCount = useMemo(
    () => monthlyWorkload.filter((member) => !member.sunday_target_met).length,
    [monthlyWorkload],
  );

  const weekendNoRegistrationShiftCount = useMemo(
    () =>
      overview?.shifts.filter((shift) => {
        const day = parseDateOnly(shift.shift_date).getDay();

        return (day === 0 || day === 6) && shift.registered_total === 0;
      }).length ?? 0,
    [overview?.shifts],
  );

  const editable =
    overview?.schedule?.status === "DRAFT" ||
    overview?.schedule?.status === "PUBLISHED";

  const updatePeriodStatusLocal = useCallback(
    (
      periodId: string,
      status: SchedulePeriod["status"],
      publishedAt?: string,
    ) => {
      setPeriods((current) =>
        current.map((period) =>
          period.id === periodId
            ? {
                ...period,
                status,
                published_at:
                  publishedAt === undefined ? period.published_at : publishedAt,
              }
            : period,
        ),
      );
    },
    [],
  );

  const refreshOverview = useCallback(async (periodId: string) => {
    const data = await getScheduleOverview(periodId);

    setOverview(data);
  }, []);

  const refreshMonthlyWorkload = useCallback(async () => {
    if (!selectedPeriodId || !monthlyReference) {
      setMonthlyWorkload([]);
      return;
    }

    setIsLoadingMonthlyWorkload(true);

    try {
      const data = await getMonthlyWorkloadSummary(
        `${monthlyReference}-01`,
        selectedPeriodId,
      );

      setMonthlyWorkload(data);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể tải dữ liệu cân bằng cuối tuần.",
      );
    } finally {
      setIsLoadingMonthlyWorkload(false);
    }
  }, [monthlyReference, selectedPeriodId]);

  useEffect(() => {
    let mounted = true;

    async function loadPeriods() {
      try {
        const data = await listSchedulePeriods();

        if (!mounted) return;

        setPeriods(data);

        if (data.length > 0) {
          const actionable = data.find((period) =>
            ["REGISTRATION_CLOSED", "DRAFT", "APPROVED", "PUBLISHED"].includes(
              period.status,
            ),
          );

          setSelectedPeriodId(actionable?.id ?? data[0].id);
        }
      } catch (error) {
        if (!mounted) return;

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải dữ liệu xếp lịch.",
        );
      } finally {
        if (mounted) {
          setIsLoadingPeriods(false);
        }
      }
    }

    void loadPeriods();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedPeriod) {
      setMonthlyReference("");
      return;
    }

    setMonthlyReference(selectedPeriod.start_date.slice(0, 7));
  }, [selectedPeriod]);

  useEffect(() => {
    void refreshMonthlyWorkload();
  }, [refreshMonthlyWorkload]);

  useEffect(() => {
    if (!selectedPeriodId) {
      setOverview(null);
      setMemberSummary([]);
      setRegistrationMembers([]);
      setMonthlyWorkload([]);
      setIsLoadingOverview(false);

      return;
    }

    let mounted = true;

    setIsLoadingOverview(true);
    setMemberSummary([]);
    setRegistrationMembers([]);

    Promise.all([
      getScheduleOverview(selectedPeriodId),
      getScheduleMemberSummary(selectedPeriodId),
    ])
      .then(([overviewData, memberData]) => {
        if (!mounted) return;

        setOverview(overviewData);
        setMemberSummary(memberData);
      })
      .catch((error) => {
        if (!mounted) return;

        setErrorMessage(
          error instanceof Error ? error.message : "Không thể tải lịch.",
        );
      })
      .finally(() => {
        if (mounted) {
          setIsLoadingOverview(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [selectedPeriodId]);

  useEffect(() => {
    if (activeTab !== "registrations" || !selectedPeriodId) {
      return;
    }

    let mounted = true;

    setIsLoadingRegistrations(true);

    getScheduleRegistrationOverview(selectedPeriodId)
      .then((data) => {
        if (mounted) {
          setRegistrationMembers(data);
        }
      })
      .catch((error) => {
        if (!mounted) return;

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải chi tiết đăng ký ca.",
        );
      })
      .finally(() => {
        if (mounted) {
          setIsLoadingRegistrations(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [activeTab, selectedPeriodId]);

  const handleGenerate = useCallback(async () => {
    if (!overview) return;

    if (overview.period.status === "DRAFT") {
      const confirmed = window.confirm(
        "Sinh lại lịch sẽ xóa toàn bộ phân công hiện tại và chạy lại thuật toán. Tiếp tục?",
      );

      if (!confirmed) return;
    }

    setIsWorkflowRunning(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const result = await generateSchedule(overview.period.id);

      await refreshOverview(overview.period.id);

      await refreshMonthlyWorkload();

      updatePeriodStatusLocal(overview.period.id, "DRAFT");

      setSuccessMessage(
        result.uncovered_shifts > 0
          ? `Đã sinh lịch. Có ${result.uncovered_shifts} ca chưa đạt mục tiêu; đây chỉ là cảnh báo và Admin vẫn có thể tiếp tục tinh chỉnh.`
          : "Đã sinh lịch tự động và tất cả ca đang đạt mục tiêu.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể thực hiện thao tác.",
      );
    } finally {
      setIsWorkflowRunning(false);
    }
  }, [
    overview,
    refreshMonthlyWorkload,
    refreshOverview,
    updatePeriodStatusLocal,
  ]);

  const handleApprove = useCallback(async () => {
    if (!overview?.schedule) return;

    if (warningShiftCount > 0) {
      const confirmed = window.confirm(
        `Hiện còn ${warningShiftCount} ca chưa đạt mục tiêu số người/giới tính. Đây chỉ là cảnh báo. Vẫn duyệt lịch?`,
      );

      if (!confirmed) return;
    }

    setIsWorkflowRunning(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const result = await approveSchedule(overview.schedule.id);

      const approvedAt = new Date().toISOString();

      setOverview((current) =>
        current?.schedule
          ? {
              ...current,
              period: {
                ...current.period,
                status: "APPROVED",
              },
              schedule: {
                ...current.schedule,
                status: "APPROVED",
                approved_at: approvedAt,
              },
            }
          : current,
      );

      updatePeriodStatusLocal(overview.period.id, "APPROVED");

      setSuccessMessage(
        (result.warning_shifts ?? warningShiftCount) > 0
          ? `Đã duyệt lịch với ${
              result.warning_shifts ?? warningShiftCount
            } cảnh báo.`
          : "Đã duyệt lịch.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể duyệt lịch.",
      );
    } finally {
      setIsWorkflowRunning(false);
    }
  }, [overview, updatePeriodStatusLocal, warningShiftCount]);

  const handlePublish = useCallback(async () => {
    if (!overview?.schedule) return;

    const warningText =
      warningShiftCount > 0
        ? ` Lịch hiện có ${warningShiftCount} ca chưa đạt mục tiêu.`
        : "";

    const confirmed = window.confirm(
      `Publish lịch này cho nhân viên?${warningText}\n\nSau khi publish, Admin vẫn có thể phân/gỡ người trực tiếp và thay đổi sẽ có hiệu lực ngay.`,
    );

    if (!confirmed) return;

    setIsWorkflowRunning(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await publishSchedule(overview.schedule.id);

      const publishedAt = new Date().toISOString();

      setOverview((current) =>
        current?.schedule
          ? {
              ...current,
              period: {
                ...current.period,
                status: "PUBLISHED",
                published_at: publishedAt,
              },
              schedule: {
                ...current.schedule,
                status: "PUBLISHED",
                published_at: publishedAt,
              },
            }
          : current,
      );

      updatePeriodStatusLocal(overview.period.id, "PUBLISHED", publishedAt);

      setSuccessMessage(
        "Đã publish lịch. Bạn vẫn có thể chỉnh phân công trực tiếp trên bảng.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể publish lịch.",
      );
    } finally {
      setIsWorkflowRunning(false);
    }
  }, [overview, updatePeriodStatusLocal, warningShiftCount]);

  const handleDiscard = useCallback(async () => {
    if (!overview) return;

    const confirmed = window.confirm(
      "Hủy lịch nháp và đưa kỳ về trạng thái đã đóng đăng ký? Toàn bộ phân công hiện tại sẽ bị xóa.",
    );

    if (!confirmed) return;

    setIsWorkflowRunning(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await discardDraftSchedule(overview.period.id);

      setOverview((current) =>
        current
          ? {
              ...current,
              period: {
                ...current.period,
                status: "REGISTRATION_CLOSED",
              },
              schedule: null,
              shifts: current.shifts.map((shift) => ({
                ...shift,
                assigned_total: 0,
                assigned_male: 0,
                assigned_female: 0,
                assignments: [],
              })),
            }
          : current,
      );

      updatePeriodStatusLocal(overview.period.id, "REGISTRATION_CLOSED");

      await refreshMonthlyWorkload();

      setSuccessMessage("Đã hủy lịch nháp.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể hủy lịch nháp.",
      );
    } finally {
      setIsWorkflowRunning(false);
    }
  }, [overview, refreshMonthlyWorkload, updatePeriodStatusLocal]);

  const openAssignmentPicker = useCallback(
    async (shift: ScheduleShiftOverview, preferredGender: AppGender | null) => {
      if (!overview?.schedule || !editable) {
        return;
      }

      setAssignmentTarget({
        shift,
        preferredGender,
      });

      setCandidates([]);
      setCandidateError(null);
      setIsLoadingCandidates(true);

      try {
        const data = await listScheduleAssignmentCandidates(
          overview.schedule.id,
          shift.id,
          preferredGender,
        );

        setCandidates(data);
      } catch (error) {
        setCandidateError(
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách nhân viên.",
        );
      } finally {
        setIsLoadingCandidates(false);
      }
    },
    [editable, overview?.schedule],
  );

  const handleAssignCandidate = useCallback(
    async (candidate: ScheduleAssignmentCandidate) => {
      if (!assignmentTarget || !overview?.schedule) {
        return;
      }

      setPendingShiftId(assignmentTarget.shift.id);

      setCandidateError(null);

      try {
        const assignmentId = await assignUserToShift(
          overview.schedule.id,
          assignmentTarget.shift.id,
          candidate.id,
          assignmentTarget.preferredGender,
        );

        const assignment: ScheduleAssignment = {
          id: assignmentId,
          user_id: candidate.id,
          full_name: candidate.full_name,
          email: candidate.email,
          gender: candidate.gender,
          source: "MANUAL",
        };

        setOverview((current) =>
          current
            ? addAssignmentToOverview(
                current,
                assignmentTarget.shift.id,
                assignment,
              )
            : current,
        );

        setMemberSummary((current) => {
          const nextMember: ScheduleMemberSummary = {
            id: candidate.id,
            full_name: candidate.full_name,
            email: candidate.email,
            gender: candidate.gender,
            max_shifts_per_week: candidate.max_shifts_per_week,
            max_shifts_per_day: candidate.max_shifts_per_day,
            registered_shift_count: candidate.available_shift_count,
          };

          const exists = current.some((item) => item.id === candidate.id);

          return exists
            ? current.map((item) =>
                item.id === candidate.id
                  ? {
                      ...item,
                      ...nextMember,
                    }
                  : item,
              )
            : [...current, nextMember];
        });

        await refreshMonthlyWorkload();

        setAssignmentTarget(null);
        setCandidates([]);

        setSuccessMessage(
          overview.schedule.status === "PUBLISHED"
            ? `Đã cập nhật lịch đã publish: ${candidate.display_name} được phân vào ${assignmentTarget.shift.name}.`
            : `Đã phân ${candidate.display_name} vào ${assignmentTarget.shift.name}.`,
        );
      } catch (error) {
        setCandidateError(
          error instanceof Error
            ? error.message
            : "Không thể phân công nhân viên.",
        );
      } finally {
        setPendingShiftId(null);
      }
    },
    [assignmentTarget, overview?.schedule, refreshMonthlyWorkload],
  );

  const handleRemoveAssignment = useCallback(
    async (assignment: ScheduleAssignment) => {
      if (!overview?.schedule || !editable) {
        return;
      }

      const confirmed = window.confirm(
        `Gỡ ${assignment.full_name?.trim() || assignment.email} khỏi ca này?`,
      );

      if (!confirmed) return;

      setPendingAssignmentId(assignment.id);

      setErrorMessage(null);
      setSuccessMessage(null);

      try {
        await removeScheduleAssignment(assignment.id);

        setOverview((current) =>
          current
            ? removeAssignmentFromOverview(current, assignment.id)
            : current,
        );

        await refreshMonthlyWorkload();

        setSuccessMessage(
          overview.schedule.status === "PUBLISHED"
            ? "Đã cập nhật lịch đã publish và gỡ nhân viên khỏi ca."
            : "Đã gỡ nhân viên khỏi ca.",
        );
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : "Không thể gỡ nhân viên.",
        );
      } finally {
        setPendingAssignmentId(null);
      }
    },
    [editable, overview?.schedule, refreshMonthlyWorkload],
  );

  return (
    <div className="page schedule-page">
      <div className="page-header schedule-page-header">
        <div>
          <p className="page-kicker">Lịch làm</p>

          <h1>Xếp lịch</h1>

          <p>
            Theo dõi bảng xếp lịch, đăng ký ca của nhân viên và cân bằng tải
            cuối tuần theo từng kỳ.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="period-form-message error" role="alert">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="period-form-message success" role="status">
          {successMessage}
        </div>
      )}

      <section className="schedule-period-toolbar">
        <div>
          <h2>Kỳ xếp lịch</h2>

          <p>Chọn kỳ cần theo dõi hoặc điều chỉnh.</p>
        </div>

        <div className="schedule-period-select">
          <label htmlFor="schedule-period">Kỳ</label>

          <select
            id="schedule-period"
            value={selectedPeriodId}
            onChange={(event) => {
              setErrorMessage(null);
              setSuccessMessage(null);

              setSelectedPeriodId(event.target.value);
            }}
            disabled={isLoadingPeriods || periods.length === 0}
          >
            {periods.map((period) => (
              <option key={period.id} value={period.id}>
                {period.name} · {getPeriodStatusLabel(period.status)}
              </option>
            ))}
          </select>
        </div>
      </section>

      <nav className="admin-section-tabs" aria-label="Nội dung xếp lịch">
        <button
          type="button"
          className={activeTab === "schedule" ? "active" : ""}
          onClick={() => setActiveTab("schedule")}
        >
          Bảng xếp lịch
        </button>

        <button
          type="button"
          className={activeTab === "registrations" ? "active" : ""}
          onClick={() => setActiveTab("registrations")}
        >
          Đăng ký ca
        </button>

        <button
          type="button"
          className={activeTab === "weekend" ? "active" : ""}
          onClick={() => setActiveTab("weekend")}
        >
          Cân bằng cuối tuần
        </button>
      </nav>

      {isLoadingPeriods || isLoadingOverview ? (
        <section className="content-card">
          <div className="loading-copy">
            <h2>Đang tải bảng xếp lịch</h2>

            <div className="loading-bar" />
          </div>
        </section>
      ) : !overview ? (
        <section className="content-card empty-state">
          <h2>Chưa có kỳ xếp lịch</h2>

          <p>Tạo kỳ xếp ca trước để bắt đầu.</p>

          <Link to="/admin/periods" className="primary-button">
            Đi tới Kỳ xếp ca
          </Link>
        </section>
      ) : (
        <>
          {activeTab === "schedule" && (
            <>
              <section className="schedule-workflow-card">
                <div className="schedule-workflow-main">
                  <div>
                    <span
                      className={`schedule-status status-${overview.period.status.toLowerCase()}`}
                    >
                      {getPeriodStatusLabel(overview.period.status)}
                    </span>

                    <h2>{overview.period.name}</h2>

                    <p>
                      {formatDateRange(
                        overview.period.start_date,
                        overview.period.end_date,
                      )}
                    </p>
                  </div>

                  <div className="schedule-workflow-actions">
                    {overview.period.status === "OPEN" && (
                      <Link className="secondary-button" to="/admin/periods">
                        Đóng đăng ký ngay
                      </Link>
                    )}

                    {overview.period.status === "REGISTRATION_CLOSED" && (
                      <button
                        type="button"
                        className="primary-button"
                        disabled={
                          isWorkflowRunning || overview.shift_count === 0
                        }
                        onClick={() => void handleGenerate()}
                      >
                        {isWorkflowRunning ? "Đang sinh..." : "Thử sinh lịch"}
                      </button>
                    )}

                    {overview.period.status === "DRAFT" && (
                      <>
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={isWorkflowRunning}
                          onClick={() => void handleGenerate()}
                        >
                          Sinh lại tự động
                        </button>

                        <button
                          type="button"
                          className="ghost-button danger"
                          disabled={isWorkflowRunning}
                          onClick={() => void handleDiscard()}
                        >
                          Hủy lịch nháp
                        </button>

                        <button
                          type="button"
                          className="primary-button"
                          disabled={isWorkflowRunning}
                          onClick={() => void handleApprove()}
                        >
                          Duyệt lịch
                        </button>
                      </>
                    )}

                    {overview.period.status === "APPROVED" && (
                      <button
                        type="button"
                        className="primary-button"
                        disabled={isWorkflowRunning}
                        onClick={() => void handlePublish()}
                      >
                        Publish lịch
                      </button>
                    )}
                  </div>
                </div>

                <div className="schedule-workflow-meta">
                  <span>
                    Deadline{" "}
                    <strong>
                      {formatDateTime(overview.period.registration_deadline)}
                    </strong>
                  </span>

                  <span>
                    Sinh lịch{" "}
                    <strong>
                      {formatDateTime(overview.schedule?.generated_at ?? null)}
                    </strong>
                  </span>

                  <span>
                    Publish{" "}
                    <strong>
                      {formatDateTime(overview.period.published_at)}
                    </strong>
                  </span>
                </div>
              </section>

              {overview.period.status === "PUBLISHED" && (
                <div className="schedule-auto-info-card">
                  <strong>Đang chỉnh lịch đã publish.</strong>

                  <span>
                    Phân hoặc gỡ nhân viên ở bảng bên dưới sẽ cập nhật lịch
                    chính thức ngay. Không cần chuyển lại DRAFT và không cần
                    publish lại.
                  </span>
                </div>
              )}

              <div className="stats-grid schedule-stats-grid">
                <div className="stat-card">
                  <div className="stat-icon">◫</div>

                  <div>
                    <span>Số ca</span>

                    <strong>{overview.shift_count}</strong>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon">♙</div>

                  <div>
                    <span>Người đã đăng ký</span>

                    <strong>{overview.registered_users}</strong>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon">✓</div>

                  <div>
                    <span>Ca đạt mục tiêu</span>

                    <strong>
                      {targetMetShiftCount}/{overview.shift_count}
                    </strong>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon">!</div>

                  <div>
                    <span>Ca cần lưu ý</span>

                    <strong>{warningShiftCount}</strong>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon">▦</div>

                  <div>
                    <span>Lượt phân công</span>

                    <strong>{totalAssignments}</strong>
                  </div>
                </div>
              </div>

              {warningShiftCount > 0 && (
                <div className="schedule-warning-card">
                  <strong>Có {warningShiftCount} ca chưa đạt mục tiêu.</strong>

                  <span>
                    Đây chỉ là cảnh báo. Lịch vẫn được duyệt/publish; Admin có
                    thể để ca chỉ có 1 người hoặc chưa đủ tỷ lệ nam/nữ nếu thực
                    tế cần.
                  </span>
                </div>
              )}

              {(missingSundayMemberCount > 0 ||
                weekendNoRegistrationShiftCount > 0) && (
                <div className="schedule-weekend-reminder">
                  <div>
                    <strong>Cần lưu ý cân bằng cuối tuần</strong>

                    <span>
                      {missingSundayMemberCount} nhân viên chưa có Chủ nhật
                      trong tháng · {weekendNoRegistrationShiftCount} ca T7/CN
                      của kỳ không có người đăng ký.
                    </span>
                  </div>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setActiveTab("weekend")}
                  >
                    Xem cân bằng
                  </button>
                </div>
              )}

              {overview.shifts.length === 0 ? (
                <section className="content-card empty-state">
                  <h3>Kỳ này chưa có ca làm</h3>

                  <p>Hãy tạo ca trước khi xếp lịch.</p>

                  <Link className="primary-button" to="/admin/shifts">
                    Đi tới Ca làm
                  </Link>
                </section>
              ) : (
                <>
                  <ScheduleSpreadsheet
                    overview={overview}
                    editable={Boolean(editable)}
                    pendingShiftId={pendingShiftId}
                    pendingAssignmentId={pendingAssignmentId}
                    onAssign={openAssignmentPicker}
                    onRemove={handleRemoveAssignment}
                    headerActions={
                      <ScheduleImageExportButton overview={overview} />
                    }
                  />

                  <ScheduleMemberSummaryTable
                    overview={overview}
                    members={memberSummary}
                  />
                </>
              )}
            </>
          )}

          {activeTab === "registrations" && (
            <ScheduleRegistrationOverview
              members={registrationMembers}
              isLoading={isLoadingRegistrations}
            />
          )}

          {activeTab === "weekend" && (
            <WeekendWorkloadPanel
              month={monthlyReference}
              members={monthlyWorkload}
              overview={overview}
              isLoading={isLoadingMonthlyWorkload}
              onMonthChange={setMonthlyReference}
            />
          )}
        </>
      )}

      {assignmentTarget && (
        <AssignmentPickerModal
          shift={assignmentTarget.shift}
          preferredGender={assignmentTarget.preferredGender}
          candidates={candidates}
          monthlyWorkload={monthlyWorkload}
          isLoading={isLoadingCandidates}
          isSubmitting={pendingShiftId === assignmentTarget.shift.id}
          errorMessage={candidateError}
          onClose={() => {
            if (pendingShiftId) return;

            setAssignmentTarget(null);
            setCandidates([]);
            setCandidateError(null);
          }}
          onAssign={handleAssignCandidate}
        />
      )}
    </div>
  );
}
