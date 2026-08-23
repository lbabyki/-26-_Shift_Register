import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { listPeriods } from "../../features/periods/periods-api";
import type {
  SchedulingPeriod,
  SchedulingPeriodStatus,
} from "../../features/periods/types";

import {
  createShiftAutomationConfig,
  deleteShiftAutomationConfig,
  listShiftAutomationConfigs,
  runShiftAutomationForLatestPeriod,
  updateShiftAutomationConfig,
} from "../../features/shifts/shift-automation-api";
import { ShiftAutomationForm } from "../../features/shifts/ShiftAutomationForm";
import { BulkShiftForm } from "../../features/shifts/BulkShiftForm";
import { ShiftAutomationTable } from "../../features/shifts/ShiftAutomationTable";
import {
  createShift,
  createShiftsBulk,
  deleteShift,
  listShifts,
  updateShift,
} from "../../features/shifts/shifts-api";
import { ShiftForm } from "../../features/shifts/ShiftForm";
import { ShiftsTable } from "../../features/shifts/ShiftsTable";
import type {
  CreateBulkShiftInput,
  CreateShiftAutomationConfigInput,
  CreateShiftInput,
  Shift,
  ShiftAutomationConfig,
  UpdateShiftAutomationConfigInput,
  UpdateShiftInput,
} from "../../features/shifts/types";

const PERIOD_STATUS_LABELS: Record<SchedulingPeriodStatus, string> = {
  OPEN: "Đang mở đăng ký",
  REGISTRATION_CLOSED: "Đã đóng đăng ký",
  GENERATING: "Đang xếp lịch",
  DRAFT: "Bản nháp",
  APPROVED: "Đã duyệt",
  PUBLISHED: "Đã công bố",
};

function formatDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);

  if (!year || !month || !day) {
    return value;
  }

  return new Intl.DateTimeFormat("vi-VN").format(
    new Date(year, month - 1, day),
  );
}

function sortShifts(items: Shift[]) {
  return [...items].sort((a, b) => {
    const dateCompare = a.shift_date.localeCompare(b.shift_date);

    if (dateCompare !== 0) {
      return dateCompare;
    }

    return a.start_time.localeCompare(b.start_time);
  });
}

type ShiftPageTab = "period" | "automation";

function sortConfigs(items: ShiftAutomationConfig[]) {
  return [...items].sort((a, b) => {
    if (a.sort_order !== b.sort_order) {
      return a.sort_order - b.sort_order;
    }

    return a.start_time.localeCompare(b.start_time);
  });
}

export function ShiftsPage() {
  const [activeTab, setActiveTab] = useState<ShiftPageTab>("period");
  const [periods, setPeriods] = useState<SchedulingPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState("");
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [automationConfigs, setAutomationConfigs] = useState<
    ShiftAutomationConfig[]
  >([]);

  const [selectedShift, setSelectedShift] = useState<Shift | null>(null);
  const [selectedAutomationConfig, setSelectedAutomationConfig] =
    useState<ShiftAutomationConfig | null>(null);

  const [isCreateShiftOpen, setIsCreateShiftOpen] = useState(false);
  const [isCreateAutomationOpen, setIsCreateAutomationOpen] = useState(false);

  const [isLoadingPeriods, setIsLoadingPeriods] = useState(true);
  const [isLoadingShifts, setIsLoadingShifts] = useState(false);
  const [isLoadingAutomation, setIsLoadingAutomation] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRunningAutomation, setIsRunningAutomation] = useState(false);

  const [pendingShiftId, setPendingShiftId] = useState<string | null>(null);
  const [pendingConfigId, setPendingConfigId] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const selectedPeriod = useMemo(
    () => periods.find((period) => period.id === selectedPeriodId) ?? null,
    [periods, selectedPeriodId],
  );

  const latestOpenPeriod = useMemo(
    () =>
      periods
        .filter(
          (period) =>
            period.status === "OPEN" &&
            period.end_date >= new Date().toISOString().slice(0, 10),
        )
        .sort((a, b) => b.start_date.localeCompare(a.start_date))[0] ?? null,
    [periods],
  );

  const enabledAutomationCount = automationConfigs.filter(
    (config) => config.enabled,
  ).length;

  const canCreateShift = selectedPeriod?.status === "OPEN";

  const canManageShift =
    selectedPeriod?.status === "OPEN" ||
    selectedPeriod?.status === "REGISTRATION_CLOSED";

  useEffect(() => {
    let mounted = true;

    async function load() {
      setIsLoadingPeriods(true);

      try {
        const data = await listPeriods();

        if (!mounted) return;

        setPeriods(data);

        if (data.length > 0) {
          const defaultPeriod =
            data.find((period) => period.status === "OPEN") ?? data[0];

          setSelectedPeriodId(defaultPeriod.id);
        }
      } catch (error) {
        if (!mounted) return;

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách kỳ xếp ca.",
        );
      } finally {
        if (mounted) {
          setIsLoadingPeriods(false);
        }
      }
    }

    void load();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function load() {
      setIsLoadingAutomation(true);

      try {
        const data = await listShiftAutomationConfigs();

        if (!mounted) return;

        setAutomationConfigs(data);
      } catch (error) {
        if (!mounted) return;

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải cấu hình ca tự động.",
        );
      } finally {
        if (mounted) {
          setIsLoadingAutomation(false);
        }
      }
    }

    void load();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedPeriodId) {
      setShifts([]);
      return;
    }

    let mounted = true;

    async function load() {
      setIsLoadingShifts(true);
      setErrorMessage(null);

      try {
        const data = await listShifts(selectedPeriodId);

        if (!mounted) return;

        setShifts(data);
      } catch (error) {
        if (!mounted) return;

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách ca.",
        );
      } finally {
        if (mounted) {
          setIsLoadingShifts(false);
        }
      }
    }

    void load();

    return () => {
      mounted = false;
    };
  }, [selectedPeriodId]);

  const closeModal = () => {
    if (isSubmitting) return;

    setIsCreateShiftOpen(false);
    setIsCreateAutomationOpen(false);
    setSelectedShift(null);
    setSelectedAutomationConfig(null);
  };

  const handleCreateShift = async (input: CreateShiftInput) => {
    if (!selectedPeriod || selectedPeriod.status !== "OPEN") {
      setErrorMessage("Chỉ có thể tạo ca khi kỳ đang mở đăng ký.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const created = await createShift(input);
      setShifts((current) => sortShifts([...current, created]));
      setSuccessMessage(`Đã tạo "${created.name}" thành công.`);
      setIsCreateShiftOpen(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể tạo ca làm.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateBulkShifts = async (input: CreateBulkShiftInput) => {
    if (!selectedPeriod || selectedPeriod.status !== "OPEN") {
      setErrorMessage("Chỉ có thể tạo ca khi kỳ đang mở đăng ký.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const created = await createShiftsBulk(input);

      setShifts((current) => sortShifts([...current, ...created]));
      setSuccessMessage(
        `Đã tạo ${created.length} ca "${input.name}" cho ${created.length} ngày.`,
      );
      setIsCreateShiftOpen(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể tạo ca hàng loạt.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateShift = async (input: UpdateShiftInput) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await updateShift(input);
      setShifts((current) =>
        sortShifts(
          current.map((shift) => (shift.id === updated.id ? updated : shift)),
        ),
      );
      setSuccessMessage(`Đã cập nhật "${updated.name}".`);
      setSelectedShift(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể cập nhật ca.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteShift = async (shift: Shift) => {
    const confirmed = window.confirm(
      `Bạn có chắc muốn xóa "${shift.name}"?\n\n` +
        `${formatDate(shift.shift_date)} ` +
        `${shift.start_time.slice(0, 5)} - ${shift.end_time.slice(0, 5)}\n\n` +
        "Hành động này không thể hoàn tác.",
    );

    if (!confirmed) return;

    setPendingShiftId(shift.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await deleteShift(shift.id);
      setShifts((current) => current.filter((item) => item.id !== shift.id));
      setSuccessMessage(`Đã xóa "${shift.name}".`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể xóa ca.",
      );
    } finally {
      setPendingShiftId(null);
    }
  };

  const handleCreateAutomationConfig = async (
    input: CreateShiftAutomationConfigInput,
  ) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const created = await createShiftAutomationConfig(input);
      setAutomationConfigs((current) => sortConfigs([...current, created]));
      setSuccessMessage(`Đã thêm cấu hình "${created.name}".`);
      setIsCreateAutomationOpen(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể tạo cấu hình ca tự động.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateAutomationConfig = async (
    input: UpdateShiftAutomationConfigInput,
  ) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await updateShiftAutomationConfig(input);
      setAutomationConfigs((current) =>
        sortConfigs(
          current.map((config) =>
            config.id === updated.id ? updated : config,
          ),
        ),
      );
      setSuccessMessage(`Đã cập nhật cấu hình "${updated.name}".`);
      setSelectedAutomationConfig(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật cấu hình ca tự động.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleAutomationConfig = async (
    config: ShiftAutomationConfig,
  ) => {
    setPendingConfigId(config.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await updateShiftAutomationConfig({
        id: config.id,
        name: config.name,
        enabled: !config.enabled,
        start_time: config.start_time.slice(0, 5),
        end_time: config.end_time.slice(0, 5),
        required_workers: config.required_workers,
        min_male: config.min_male,
        min_female: config.min_female,
        weekdays: config.weekdays,
        sort_order: config.sort_order,
      });

      setAutomationConfigs((current) =>
        sortConfigs(
          current.map((item) => (item.id === updated.id ? updated : item)),
        ),
      );

      setSuccessMessage(
        updated.enabled
          ? `Đã bật cấu hình "${updated.name}".`
          : `Đã tắt cấu hình "${updated.name}".`,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể đổi trạng thái cấu hình.",
      );
    } finally {
      setPendingConfigId(null);
    }
  };

  const handleDeleteAutomationConfig = async (
    config: ShiftAutomationConfig,
  ) => {
    const confirmed = window.confirm(
      `Xóa cấu hình "${config.name}"?\n\n` +
        "Nếu cấu hình đã từng sinh ca, hệ thống sẽ không cho xóa và bạn nên tắt cấu hình.",
    );

    if (!confirmed) return;

    setPendingConfigId(config.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await deleteShiftAutomationConfig(config.id);
      setAutomationConfigs((current) =>
        current.filter((item) => item.id !== config.id),
      );
      setSuccessMessage(`Đã xóa cấu hình "${config.name}".`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể xóa cấu hình.",
      );
    } finally {
      setPendingConfigId(null);
    }
  };

  const handleRunAutomation = async () => {
    if (!latestOpenPeriod) {
      setErrorMessage("Không có kỳ OPEN phù hợp để tự động tạo ca.");
      return;
    }

    if (enabledAutomationCount === 0) {
      setErrorMessage("Chưa có cấu hình ca tự động nào đang bật.");
      return;
    }

    const confirmed = window.confirm(
      `Chạy tự động tạo ca cho kỳ mới nhất:\n${latestOpenPeriod.name}?\n\n` +
        "Hệ thống chỉ tạo các ca còn thiếu, không tạo trùng ca đã sinh từ cùng cấu hình.",
    );

    if (!confirmed) return;

    setIsRunningAutomation(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const createdCount = await runShiftAutomationForLatestPeriod();

      setSelectedPeriodId(latestOpenPeriod.id);
      const refreshed = await listShifts(latestOpenPeriod.id);
      setShifts(refreshed);

      setSuccessMessage(
        createdCount > 0
          ? `Đã tự động tạo ${createdCount} ca cho kỳ "${latestOpenPeriod.name}".`
          : `Không có ca mới cần tạo cho kỳ "${latestOpenPeriod.name}".`,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể chạy tự động tạo ca.",
      );
    } finally {
      setIsRunningAutomation(false);
    }
  };

  const isShiftModalOpen = isCreateShiftOpen || selectedShift !== null;
  const isAutomationModalOpen =
    isCreateAutomationOpen || selectedAutomationConfig !== null;

  return (
    <div className="page">
      <div className="page-header shifts-page-header">
        <div>
          <p className="page-kicker">Quản lý</p>
          <h1>Ca làm</h1>
          <p>
            Cấu hình các loại ca tự động và quản lý ca làm của từng kỳ xếp ca.
          </p>
        </div>

        <div className="shift-header-actions">
          {activeTab === "automation" ? (
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setSelectedAutomationConfig(null);
                setIsCreateAutomationOpen(true);
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
            >
              + Thêm cấu hình
            </button>
          ) : (
            <button
              type="button"
              className="primary-button add-shift-button"
              disabled={!canCreateShift}
              onClick={() => {
                if (!canCreateShift) return;

                setSelectedShift(null);
                setIsCreateShiftOpen(true);
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
            >
              <span className="button-plus">+</span>
              Thêm ca
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="page-alert error" role="alert">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="page-alert success" role="status">
          {successMessage}
        </div>
      )}

      <nav className="admin-section-tabs" aria-label="Nội dung ca làm">
        <button
          type="button"
          className={activeTab === "period" ? "active" : ""}
          onClick={() => setActiveTab("period")}
        >
          Ca theo kỳ
        </button>
        <button
          type="button"
          className={activeTab === "automation" ? "active" : ""}
          onClick={() => setActiveTab("automation")}
        >
          Cấu hình ca tự động
        </button>
      </nav>

      {activeTab === "automation" && (
        <>
          <section className="shift-automation-overview">
            <div>
              <p className="page-kicker">Automation</p>
              <h2>Tự động tạo ca</h2>
              <p>
                Kỳ mới sẽ tự nhận các loại ca đang bật. Có thể chạy lại cho kỳ
                OPEN mới nhất để tạo các ca còn thiếu.
              </p>
            </div>

            <div className="shift-automation-overview-actions">
              <div className="shift-automation-target">
                <span>Kỳ mục tiêu</span>
                <strong>{latestOpenPeriod?.name ?? "Không có kỳ OPEN"}</strong>
              </div>

              <button
                type="button"
                className="primary-button"
                onClick={() => void handleRunAutomation()}
                disabled={
                  isRunningAutomation ||
                  isLoadingAutomation ||
                  enabledAutomationCount === 0 ||
                  !latestOpenPeriod
                }
              >
                {isRunningAutomation ? "Đang tạo ca..." : "Chạy ngay"}
              </button>
            </div>
          </section>

          {isLoadingAutomation ? (
            <section className="content-card">
              <div className="loading-copy">
                <h2>Đang tải cấu hình ca tự động</h2>
                <div className="loading-bar" />
              </div>
            </section>
          ) : (
            <ShiftAutomationTable
              configs={automationConfigs}
              pendingConfigId={pendingConfigId}
              onEdit={(config) => {
                setIsCreateAutomationOpen(false);
                setSelectedAutomationConfig(config);
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              onToggle={handleToggleAutomationConfig}
              onDelete={handleDeleteAutomationConfig}
            />
          )}
        </>
      )}

      {activeTab === "period" && (
        <>
          <section className="shift-period-card shift-period-card-spaced">
            <div className="shift-period-selector">
              <div>
                <h2>Ca theo kỳ xếp ca</h2>
                <p>Chọn kỳ để xem và quản lý các ca đã được tạo.</p>
              </div>

              <div className="shift-period-select-wrapper">
                <label htmlFor="shift-period">Kỳ xếp ca</label>
                <select
                  id="shift-period"
                  value={selectedPeriodId}
                  onChange={(event) => {
                    setSelectedPeriodId(event.target.value);
                    setSelectedShift(null);
                    setIsCreateShiftOpen(false);
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  disabled={isLoadingPeriods || periods.length === 0}
                >
                  {periods.map((period) => (
                    <option key={period.id} value={period.id}>
                      {period.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedPeriod && (
              <div className="shift-period-summary">
                <div>
                  <span>Thời gian</span>
                  <strong>
                    {formatDate(selectedPeriod.start_date)} →{" "}
                    {formatDate(selectedPeriod.end_date)}
                  </strong>
                </div>
                <div>
                  <span>Trạng thái</span>
                  <strong>{PERIOD_STATUS_LABELS[selectedPeriod.status]}</strong>
                </div>
                <div>
                  <span>Số ca</span>
                  <strong>{shifts.length}</strong>
                </div>
              </div>
            )}
          </section>

          {!isLoadingPeriods && periods.length === 0 && (
            <section className="content-card">
              <div className="empty-state">
                <h2>Chưa có kỳ xếp ca</h2>
                <p>Hãy tạo kỳ xếp ca trước khi tạo ca làm.</p>
              </div>
            </section>
          )}

          {selectedPeriod?.status === "REGISTRATION_CLOSED" && (
            <div className="shift-page-notice warning">
              Kỳ này đã đóng đăng ký. Không thể tạo ca thủ công mới. Ca hiện có
              chỉ sửa hoặc xóa được nếu chưa có thành viên đăng ký.
            </div>
          )}

          {selectedPeriod &&
            !["OPEN", "REGISTRATION_CLOSED"].includes(
              selectedPeriod.status,
            ) && (
              <div className="shift-page-notice locked">
                Kỳ đã bước vào quá trình xếp lịch. Danh sách ca hiện bị khóa
                chỉnh sửa.
              </div>
            )}

          {selectedPeriodId &&
            (isLoadingShifts ? (
              <section className="content-card">
                <div className="loading-copy">
                  <h2>Đang tải ca làm</h2>
                  <div className="loading-bar" />
                </div>
              </section>
            ) : (
              <ShiftsTable
                shifts={shifts}
                pendingShiftId={pendingShiftId}
                canManage={canManageShift}
                onEdit={(shift) => {
                  setIsCreateShiftOpen(false);
                  setSelectedShift(shift);
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                onDelete={handleDeleteShift}
              />
            ))}
        </>
      )}

      {isShiftModalOpen &&
        selectedPeriod &&
        createPortal(
          <div
            className="period-modal-overlay"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeModal();
            }}
          >
            <div
              className="period-modal shift-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="shift-modal-title"
            >
              <div className="period-modal-top">
                <div>
                  <h2 id="shift-modal-title">
                    {selectedShift ? "Chỉnh sửa ca làm" : "Thêm ca hàng loạt"}
                  </h2>
                  <p>{selectedPeriod.name}</p>
                </div>

                <button
                  type="button"
                  className="period-modal-close"
                  aria-label="Đóng"
                  onClick={closeModal}
                  disabled={isSubmitting}
                >
                  ×
                </button>
              </div>

              {selectedShift ? (
                <ShiftForm
                  key={selectedShift.id}
                  periodId={selectedPeriod.id}
                  periodStartDate={selectedPeriod.start_date}
                  periodEndDate={selectedPeriod.end_date}
                  initialShift={selectedShift}
                  isSubmitting={isSubmitting}
                  onCreate={handleCreateShift}
                  onUpdate={handleUpdateShift}
                  onCancel={closeModal}
                />
              ) : (
                <BulkShiftForm
                  key={`bulk-create-${selectedPeriod.id}`}
                  periodId={selectedPeriod.id}
                  periodStartDate={selectedPeriod.start_date}
                  periodEndDate={selectedPeriod.end_date}
                  isSubmitting={isSubmitting}
                  onCreate={handleCreateBulkShifts}
                  onCancel={closeModal}
                />
              )}
            </div>
          </div>,
          document.body,
        )}

      {isAutomationModalOpen &&
        createPortal(
          <div
            className="period-modal-overlay"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeModal();
            }}
          >
            <div
              className="period-modal shift-automation-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="shift-automation-modal-title"
            >
              <div className="period-modal-top">
                <div>
                  <h2 id="shift-automation-modal-title">
                    {selectedAutomationConfig
                      ? "Chỉnh sửa cấu hình ca"
                      : "Thêm cấu hình ca tự động"}
                  </h2>
                  <p>
                    Mỗi cấu hình sẽ sinh một loại ca cho các ngày được chọn
                    trong kỳ.
                  </p>
                </div>

                <button
                  type="button"
                  className="period-modal-close"
                  aria-label="Đóng"
                  onClick={closeModal}
                  disabled={isSubmitting}
                >
                  ×
                </button>
              </div>

              <ShiftAutomationForm
                key={selectedAutomationConfig?.id ?? "create-automation-config"}
                initialConfig={selectedAutomationConfig}
                isSubmitting={isSubmitting}
                onCreate={handleCreateAutomationConfig}
                onUpdate={handleUpdateAutomationConfig}
                onCancel={closeModal}
              />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
