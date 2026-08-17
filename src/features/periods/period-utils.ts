import type { PeriodPreset } from "./types";

function formatInputDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDisplayDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();

  return `${day}/${month}/${year}`;
}

/**
 * Sinh kỳ làm việc của tuần tiếp theo.
 *
 * Quy ước:
 * - Bắt đầu: Thứ 2
 * - Kết thúc: Chủ nhật
 * - Tổng: 7 ngày
 *
 * Ví dụ:
 * 24/08/2026 - 30/08/2026
 */
export function getNextWeekPreset(referenceDate = new Date()): PeriodPreset {
  const current = new Date(referenceDate);

  current.setHours(0, 0, 0, 0);

  // JS:
  // Sunday = 0
  // Monday = 1
  // ...
  // Saturday = 6
  const currentDay = current.getDay();

  // Luôn lấy THỨ 2 của TUẦN TIẾP THEO.
  const daysUntilNextMonday = currentDay === 0 ? 1 : 8 - currentDay;

  const startDate = new Date(current);

  startDate.setDate(current.getDate() + daysUntilNextMonday);

  const endDate = new Date(startDate);

  // Monday -> Sunday = 7 ngày.
  endDate.setDate(startDate.getDate() + 6);

  return {
    name:
      `${formatDisplayDate(startDate)} - ` + `${formatDisplayDate(endDate)}`,

    start_date: formatInputDate(startDate),

    end_date: formatInputDate(endDate),
  };
}
