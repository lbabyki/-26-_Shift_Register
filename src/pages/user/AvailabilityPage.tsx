import { useEffect, useMemo, useState } from "react";

import {
  getMyAvailability,
  listAvailabilityShifts,
  listRegistrationPeriods,
  submitMyAvailability,
} from "../../features/availability/availability-api";

import { AvailabilityForm } from "../../features/availability/AvailabilityForm";

import type {
  AvailabilityPeriod,
  AvailabilityShift,
  MyAvailability,
} from "../../features/availability/types";

function formatDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);

  if (!year || !month || !day) {
    return value;
  }

  return new Intl.DateTimeFormat("vi-VN").format(
    new Date(year, month - 1, day),
  );
}

function formatDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function setsEqual(left: Set<string>, right: Set<string>): boolean {
  if (left.size !== right.size) {
    return false;
  }

  for (const value of left) {
    if (!right.has(value)) {
      return false;
    }
  }

  return true;
}

export function AvailabilityPage() {
  const [periods, setPeriods] = useState<AvailabilityPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState("");
  const [shifts, setShifts] = useState<AvailabilityShift[]>([]);
  const [availability, setAvailability] = useState<MyAvailability | null>(null);

  const [selectedShiftIds, setSelectedShiftIds] = useState<Set<string>>(
    new Set(),
  );
  const [savedShiftIds, setSavedShiftIds] = useState<Set<string>>(new Set());

  const [isLoadingPeriods, setIsLoadingPeriods] = useState(true);
  const [isLoadingRegistration, setIsLoadingRegistration] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  const selectedPeriod = useMemo(
    () => periods.find((period) => period.id === selectedPeriodId) ?? null,
    [periods, selectedPeriodId],
  );

  const canEdit = useMemo(() => {
    if (!selectedPeriod) {
      return false;
    }

    if (selectedPeriod.status !== "OPEN") {
      return false;
    }

    return (
      new Date(selectedPeriod.registration_deadline).getTime() >= currentTime
    );
  }, [currentTime, selectedPeriod]);

  const isDirty = useMemo(
    () => !setsEqual(selectedShiftIds, savedShiftIds),
    [savedShiftIds, selectedShiftIds],
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 30_000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadPeriods() {
      try {
        const data = await listRegistrationPeriods();

        if (!mounted) {
          return;
        }

        setPeriods(data);

        if (data.length > 0) {
          const now = Date.now();

          const openPeriod = data.find(
            (period) =>
              period.status === "OPEN" &&
              new Date(period.registration_deadline).getTime() >= now,
          );

          setSelectedPeriodId(openPeriod?.id ?? data[data.length - 1].id);
        }
      } catch (error) {
        if (!mounted) {
          return;
        }

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải kỳ đăng ký ca.",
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
    if (!selectedPeriodId) {
      setShifts([]);
      setAvailability(null);
      setSelectedShiftIds(new Set());
      setSavedShiftIds(new Set());
      return;
    }

    let mounted = true;

    async function loadRegistration() {
      setIsLoadingRegistration(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      try {
        const [shiftData, availabilityData] = await Promise.all([
          listAvailabilityShifts(selectedPeriodId),
          getMyAvailability(selectedPeriodId),
        ]);

        if (!mounted) {
          return;
        }

        const savedIds = new Set(availabilityData?.selected_shift_ids ?? []);

        setShifts(shiftData);
        setAvailability(availabilityData);
        setSelectedShiftIds(new Set(savedIds));
        setSavedShiftIds(new Set(savedIds));
      } catch (error) {
        if (!mounted) {
          return;
        }

        setErrorMessage(
          error instanceof Error ? error.message : "Không thể tải đăng ký ca.",
        );
      } finally {
        if (mounted) {
          setIsLoadingRegistration(false);
        }
      }
    }

    void loadRegistration();

    return () => {
      mounted = false;
    };
  }, [selectedPeriodId]);

  const handleToggle = (shiftId: string) => {
    if (!canEdit || isSubmitting) {
      return;
    }

    setSelectedShiftIds((current) => {
      const next = new Set(current);

      if (next.has(shiftId)) {
        next.delete(shiftId);
      } else {
        next.add(shiftId);
      }

      return next;
    });

    setSuccessMessage(null);
  };

  const handleSetDaySelection = (shiftIds: string[], shouldSelect: boolean) => {
    if (!canEdit || isSubmitting) {
      return;
    }

    setSelectedShiftIds((current) => {
      const next = new Set(current);

      for (const shiftId of shiftIds) {
        if (shouldSelect) {
          next.add(shiftId);
        } else {
          next.delete(shiftId);
        }
      }

      return next;
    });

    setSuccessMessage(null);
  };

  const handleSubmit = async () => {
    if (!selectedPeriod || !canEdit) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const shiftIds = Array.from(selectedShiftIds);

      const result = await submitMyAvailability(selectedPeriod.id, shiftIds);

      const nextSaved = new Set(shiftIds);
      setSavedShiftIds(nextSaved);

      setAvailability((current) => ({
        ...(current ?? {
          id: result.availability_id,
          period_id: result.period_id,
          submitted_at: result.submitted_at,
          updated_at: result.submitted_at,
          selected_shift_ids: [],
        }),
        id: result.availability_id,
        period_id: result.period_id,
        submitted_at: result.submitted_at,
        updated_at: result.submitted_at,
        selected_shift_ids: shiftIds,
      }));

      setSuccessMessage(
        `Đã lưu đăng ký thành công. Hệ thống đã ghi nhận ${result.selected_count} ca có thể làm.`,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể lưu đăng ký ca.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="page availability-page">
      <div className="page-header">
        <div>
          <p className="page-kicker">Lịch làm</p>
          <h1>Đăng ký ca</h1>
          <p>
            Chọn tất cả những ca bạn có thể làm trong tuần. Hệ thống sẽ dùng dữ
            liệu này khi tự động xếp lịch.
          </p>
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

      {isLoadingPeriods ? (
        <section className="content-card">
          <div className="loading-copy">
            <h2>Đang tải kỳ đăng ký</h2>
            <div className="loading-bar" />
          </div>
        </section>
      ) : periods.length === 0 ? (
        <section className="content-card availability-no-period">
          <h2>Hiện chưa có kỳ đăng ký</h2>
          <p>Vui lòng quay lại khi Admin mở kỳ đăng ký ca tiếp theo.</p>
        </section>
      ) : (
        <>
          <section className="availability-period-card">
            <div className="availability-period-top">
              <div>
                <h2>Kỳ đăng ký</h2>
                <p>Chọn kỳ để xem và cập nhật lịch có thể làm.</p>
              </div>

              <div className="availability-period-select">
                <label htmlFor="availability-period">Kỳ xếp ca</label>

                <select
                  id="availability-period"
                  value={selectedPeriodId}
                  onChange={(event) => setSelectedPeriodId(event.target.value)}
                  disabled={isLoadingRegistration || isSubmitting}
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
              <div className="availability-period-summary">
                <div>
                  <span>Thời gian</span>
                  <strong>
                    {formatDate(selectedPeriod.start_date)} →{" "}
                    {formatDate(selectedPeriod.end_date)}
                  </strong>
                </div>

                <div>
                  <span>Deadline</span>
                  <strong>
                    {formatDateTime(selectedPeriod.registration_deadline)}
                  </strong>
                </div>

                <div>
                  <span>Trạng thái</span>
                  <strong
                    className={
                      canEdit ? "availability-open" : "availability-locked"
                    }
                  >
                    {canEdit ? "Đang mở đăng ký" : "Đã khóa đăng ký"}
                  </strong>
                </div>

                <div>
                  <span>Đăng ký gần nhất</span>
                  <strong>
                    {availability
                      ? formatDateTime(availability.submitted_at)
                      : "Chưa đăng ký"}
                  </strong>
                </div>
              </div>
            )}
          </section>

          {!canEdit && selectedPeriod && (
            <div className="availability-lock-notice">
              Kỳ này đã đóng hoặc đã qua deadline. Bạn vẫn có thể xem lựa chọn
              đã đăng ký nhưng không thể chỉnh sửa.
            </div>
          )}

          {isLoadingRegistration ? (
            <section className="content-card">
              <div className="loading-copy">
                <h2>Đang tải ca làm</h2>
                <div className="loading-bar" />
              </div>
            </section>
          ) : (
            <AvailabilityForm
              shifts={shifts}
              selectedShiftIds={selectedShiftIds}
              disabled={!canEdit}
              isSubmitting={isSubmitting}
              isDirty={isDirty}
              onToggle={handleToggle}
              onSetDaySelection={handleSetDaySelection}
              onSubmit={handleSubmit}
            />
          )}
        </>
      )}
    </div>
  );
}
