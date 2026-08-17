import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import {
  closePeriodRegistration,
  createPeriod,
  deletePeriod,
  listPeriods,
  reopenPeriodRegistration,
  updatePeriod,
} from "../../features/periods/periods-api";
import {
  getAutomationHealth,
  getPeriodAutomationConfig,
  updatePeriodAutomationConfig,
} from "../../features/periods/period-config-api";
import { PeriodAutomationCard } from "../../features/periods/PeriodAutomationCard";
import { PeriodAutomationForm } from "../../features/periods/PeriodAutomationForm";
import { PeriodForm } from "../../features/periods/PeriodForm";
import { PeriodsTable } from "../../features/periods/PeriodsTable";
import { ReopenPeriodForm } from "../../features/periods/ReopenPeriodForm";
import type {
  AutomationHealth,
  CreatePeriodInput,
  PeriodAutomationConfig,
  SchedulingPeriod,
  UpdatePeriodAutomationConfigInput,
  UpdatePeriodInput,
} from "../../features/periods/types";

export function PeriodsPage() {
  const [periods, setPeriods] = useState<SchedulingPeriod[]>([]);
  const [automationConfig, setAutomationConfig] =
    useState<PeriodAutomationConfig | null>(null);
  const [automationHealth, setAutomationHealth] =
    useState<AutomationHealth | null>(null);

  const [selectedPeriod, setSelectedPeriod] = useState<SchedulingPeriod | null>(
    null,
  );
  const [reopenPeriod, setReopenPeriod] = useState<SchedulingPeriod | null>(
    null,
  );
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isAutomationOpen, setIsAutomationOpen] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRefreshingHealth, setIsRefreshingHealth] = useState(false);
  const [pendingPeriodId, setPendingPeriodId] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const refreshAutomationHealth = useCallback(async () => {
    setIsRefreshingHealth(true);

    try {
      const health = await getAutomationHealth();
      setAutomationHealth(health);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể kiểm tra trạng thái automation.",
      );
    } finally {
      setIsRefreshingHealth(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function load() {
      try {
        const [periodData, configData] = await Promise.all([
          listPeriods(),
          getPeriodAutomationConfig(),
        ]);

        if (!isMounted) return;

        setPeriods(periodData);
        setAutomationConfig(configData);

        try {
          const healthData = await getAutomationHealth();
          if (isMounted) setAutomationHealth(healthData);
        } catch {
          if (isMounted) setAutomationHealth(null);
        }
      } catch (error) {
        if (!isMounted) return;

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải dữ liệu kỳ xếp ca.",
        );
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void load();

    return () => {
      isMounted = false;
    };
  }, []);

  const closeModal = () => {
    if (isSubmitting) return;

    setIsCreateOpen(false);
    setIsAutomationOpen(false);
    setSelectedPeriod(null);
    setReopenPeriod(null);
  };

  const handleCreate = async (input: CreatePeriodInput) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const created = await createPeriod(input);
      setPeriods((current) => [created, ...current]);
      setSuccessMessage("Đã tạo kỳ xếp ca thành công.");
      setIsCreateOpen(false);
      void refreshAutomationHealth();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể tạo kỳ xếp ca.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdate = async (input: UpdatePeriodInput) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await updatePeriod(input);
      setPeriods((current) =>
        current.map((period) => (period.id === updated.id ? updated : period)),
      );
      setSuccessMessage("Đã cập nhật kỳ xếp ca.");
      setSelectedPeriod(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể cập nhật kỳ.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (period: SchedulingPeriod) => {
    const confirmed = window.confirm(
      `Bạn có chắc muốn xóa "${period.name}"?\n\nHành động này không thể hoàn tác.`,
    );

    if (!confirmed) return;

    setPendingPeriodId(period.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await deletePeriod(period.id);
      setPeriods((current) => current.filter((item) => item.id !== period.id));
      setSuccessMessage(`Đã xóa kỳ "${period.name}".`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể xóa kỳ.",
      );
    } finally {
      setPendingPeriodId(null);
    }
  };

  const handleCloseRegistration = async (period: SchedulingPeriod) => {
    const confirmed = window.confirm(
      `Đóng đăng ký cho "${period.name}"?\n\nHệ thống sẽ khóa đăng ký và thử sinh lịch nháp ngay. Nếu sinh lịch lỗi, kỳ vẫn giữ trạng thái đã đóng.`,
    );

    if (!confirmed) return;

    setPendingPeriodId(period.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await closePeriodRegistration(period.id);

      setPeriods((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );

      if (updated.status === "DRAFT") {
        setSuccessMessage(
          `Đã đóng đăng ký và sinh lịch nháp cho "${period.name}".`,
        );
      } else {
        setErrorMessage(
          `Đã đóng đăng ký cho "${period.name}" nhưng sinh lịch tự động không thành công. Kỳ vẫn được khóa; vào trang Xếp lịch để thử sinh lại.`,
        );
      }

      void refreshAutomationHealth();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể đóng đăng ký.",
      );
    } finally {
      setPendingPeriodId(null);
    }
  };

  const handleReopenRegistration = async (deadline: string) => {
    if (!reopenPeriod) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await reopenPeriodRegistration(reopenPeriod.id, deadline);
      setPeriods((current) =>
        current.map((period) => (period.id === updated.id ? updated : period)),
      );
      setSuccessMessage(`Đã mở lại đăng ký cho "${updated.name}".`);
      setReopenPeriod(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể mở lại đăng ký.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAutomationUpdate = async (
    input: UpdatePeriodAutomationConfigInput,
  ) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await updatePeriodAutomationConfig(input);
      setAutomationConfig(updated);
      setSuccessMessage(
        updated.auto_create_enabled
          ? "Đã bật tự động tạo kỳ. Trạng thái engine sẽ được kiểm tra lại."
          : "Đã tắt tự động tạo kỳ.",
      );
      setIsAutomationOpen(false);
      void refreshAutomationHealth();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật cấu hình tự động.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isPeriodModalOpen = isCreateOpen || selectedPeriod !== null;

  return (
    <div className="page">
      <div className="page-header periods-page-header">
        <div>
          <p className="page-kicker">Quản lý</p>
          <h1>Kỳ xếp ca</h1>
          <p>
            Quản lý chu kỳ đăng ký và theo dõi trạng thái thực tế của các job tự
            động tạo kỳ, tạo ca và đóng kỳ/sinh lịch.
          </p>
        </div>

        <button
          type="button"
          className="primary-button add-period-button"
          onClick={() => {
            setSelectedPeriod(null);
            setReopenPeriod(null);
            setErrorMessage(null);
            setSuccessMessage(null);
            setIsCreateOpen(true);
          }}
        >
          <span className="button-plus">+</span>
          Tạo kỳ thủ công
        </button>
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

      {!isLoading && automationConfig && (
        <PeriodAutomationCard
          config={automationConfig}
          health={automationHealth}
          isRefreshingHealth={isRefreshingHealth}
          onRefreshHealth={() => void refreshAutomationHealth()}
          onEdit={() => {
            setErrorMessage(null);
            setSuccessMessage(null);
            setIsAutomationOpen(true);
          }}
        />
      )}

      {isLoading ? (
        <section className="content-card">
          <div className="loading-copy">
            <h2>Đang tải kỳ xếp ca</h2>
            <div className="loading-bar" />
          </div>
        </section>
      ) : (
        <PeriodsTable
          periods={periods}
          pendingPeriodId={pendingPeriodId}
          onEdit={(period) => {
            setIsCreateOpen(false);
            setReopenPeriod(null);
            setErrorMessage(null);
            setSuccessMessage(null);
            setSelectedPeriod(period);
          }}
          onCloseRegistration={handleCloseRegistration}
          onDelete={handleDelete}
          onReopenRegistration={(period) => {
            setSelectedPeriod(null);
            setIsCreateOpen(false);
            setErrorMessage(null);
            setSuccessMessage(null);
            setReopenPeriod(period);
          }}
        />
      )}

      {isPeriodModalOpen &&
        createPortal(
          <div
            className="period-modal-overlay"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeModal();
            }}
          >
            <div
              className="period-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="period-modal-title"
            >
              <div className="period-modal-top">
                <div>
                  <h2 id="period-modal-title">
                    {selectedPeriod ? "Chỉnh sửa kỳ xếp ca" : "Tạo kỳ thủ công"}
                  </h2>
                  <p>
                    {selectedPeriod
                      ? "Cập nhật thời gian và hạn đăng ký của kỳ."
                      : "Tạo một kỳ thủ công ngoài cơ chế tự động."}
                  </p>
                </div>

                <button
                  type="button"
                  className="period-modal-close"
                  onClick={closeModal}
                  disabled={isSubmitting}
                  aria-label="Đóng"
                >
                  ×
                </button>
              </div>

              <PeriodForm
                key={selectedPeriod?.id ?? "create-period"}
                mode={selectedPeriod ? "edit" : "create"}
                initialPeriod={selectedPeriod}
                isSubmitting={isSubmitting}
                onCreate={handleCreate}
                onUpdate={handleUpdate}
                onCancel={closeModal}
              />
            </div>
          </div>,
          document.body,
        )}

      {isAutomationOpen &&
        automationConfig &&
        createPortal(
          <div
            className="period-modal-overlay"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeModal();
            }}
          >
            <div
              className="period-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="automation-modal-title"
            >
              <div className="period-modal-top">
                <div>
                  <h2 id="automation-modal-title">Cấu hình tự động tạo kỳ</h2>
                  <p>
                    Thiết lập thời điểm hệ thống tự tạo kỳ đăng ký hàng tuần.
                  </p>
                </div>

                <button
                  type="button"
                  className="period-modal-close"
                  onClick={closeModal}
                  disabled={isSubmitting}
                  aria-label="Đóng"
                >
                  ×
                </button>
              </div>

              <PeriodAutomationForm
                key={automationConfig.updated_at}
                config={automationConfig}
                isSubmitting={isSubmitting}
                onCancel={closeModal}
                onSubmit={handleAutomationUpdate}
              />
            </div>
          </div>,
          document.body,
        )}

      {reopenPeriod &&
        createPortal(
          <div
            className="period-modal-overlay"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeModal();
            }}
          >
            <div
              className="period-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="reopen-modal-title"
            >
              <div className="period-modal-top">
                <div>
                  <h2 id="reopen-modal-title">Mở lại đăng ký</h2>
                  <p>{reopenPeriod.name}</p>
                </div>

                <button
                  type="button"
                  className="period-modal-close"
                  onClick={closeModal}
                  disabled={isSubmitting}
                  aria-label="Đóng"
                >
                  ×
                </button>
              </div>

              <ReopenPeriodForm
                isSubmitting={isSubmitting}
                onCancel={closeModal}
                onSubmit={handleReopenRegistration}
              />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
