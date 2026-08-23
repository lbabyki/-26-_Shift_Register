import { memo, useMemo, useState } from "react";

import type { ScheduleOverview } from "./types";

type ScheduleImageExportButtonProps = {
  overview: ScheduleOverview;
};

const WEEKDAY_LABELS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDayMonth(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  }).format(parseDateOnly(value));
}

function formatFileDate(value: string): string {
  const [year, month, day] = value.split("-");
  return `${day}-${month}-${year}`;
}

function getDatesInRange(startDate: string, endDate: string): string[] {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  const result: string[] = [];

  for (
    let cursor = new Date(start);
    cursor <= end;
    cursor.setDate(cursor.getDate() + 1)
  ) {
    const year = cursor.getFullYear();
    const month = String(cursor.getMonth() + 1).padStart(2, "0");
    const day = String(cursor.getDate()).padStart(2, "0");
    result.push(`${year}-${month}-${day}`);
  }

  return result;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  value: string,
  maxWidth: number,
): string[] {
  const words = value.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;

    if (ctx.measureText(next).width <= maxWidth || !current) {
      current = next;
    } else {
      lines.push(current);
      current = word;
    }
  }

  if (current) lines.push(current);
  return lines.length > 0 ? lines : [value];
}

export const ScheduleImageExportButton = memo(
  function ScheduleImageExportButton({
    overview,
  }: ScheduleImageExportButtonProps) {
    const [isExporting, setIsExporting] = useState(false);

    const totalAssignments = useMemo(
      () =>
        overview.shifts.reduce(
          (total, shift) => total + shift.assignments.length,
          0,
        ),
      [overview.shifts],
    );

    const handleExport = () => {
      if (isExporting || totalAssignments === 0) return;

      setIsExporting(true);

      try {
        const dates = getDatesInRange(
          overview.period.start_date,
          overview.period.end_date,
        );

        const namesByDate = new Map<string, string[]>();
        for (const date of dates) namesByDate.set(date, []);

        for (const shift of overview.shifts) {
          const names = namesByDate.get(shift.shift_date) ?? [];
          const unique = new Set(names);

          for (const assignment of shift.assignments) {
            unique.add(assignment.full_name?.trim() || assignment.email);
          }

          namesByDate.set(
            shift.shift_date,
            [...unique].sort((a, b) => a.localeCompare(b, "vi")),
          );
        }

        const scale = 2;
        const columnWidth = 220;
        const horizontalPadding = 54;
        const titleHeight = 116;
        const headerHeight = 92;
        const innerPadding = 18;
        const fontSize = 22;
        const lineHeight = 31;

        const measureCanvas = document.createElement("canvas");
        const measureCtx = measureCanvas.getContext("2d");
        if (!measureCtx) throw new Error("Trình duyệt không hỗ trợ Canvas.");

        measureCtx.font = `600 ${fontSize}px Arial, sans-serif`;

        const wrappedNames = dates.map((date) =>
          (namesByDate.get(date) ?? []).flatMap((name) =>
            wrapText(measureCtx, name, columnWidth - innerPadding * 2),
          ),
        );

        const maxNameLines = Math.max(
          1,
          ...wrappedNames.map((lines) => lines.length),
        );
        const bodyHeight = Math.max(220, maxNameLines * lineHeight + 54);
        const logicalWidth = horizontalPadding * 2 + columnWidth * dates.length;
        const logicalHeight = titleHeight + headerHeight + bodyHeight + 52;

        const canvas = document.createElement("canvas");
        canvas.width = logicalWidth * scale;
        canvas.height = logicalHeight * scale;

        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Trình duyệt không hỗ trợ Canvas.");

        ctx.scale(scale, scale);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, logicalWidth, logicalHeight);

        ctx.fillStyle = "#111827";
        ctx.font = "700 34px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("LỊCH LÀM VIỆC", logicalWidth / 2, 48);

        ctx.fillStyle = "#4b5563";
        ctx.font = "500 20px Arial, sans-serif";
        ctx.fillText(
          `${formatDayMonth(overview.period.start_date)} - ${formatDayMonth(
            overview.period.end_date,
          )}`,
          logicalWidth / 2,
          82,
        );

        const tableX = horizontalPadding;
        const tableY = titleHeight;

        dates.forEach((date, index) => {
          const x = tableX + index * columnWidth;
          const parsed = parseDateOnly(date);

          ctx.fillStyle = "#f3f4f6";
          ctx.fillRect(x, tableY, columnWidth, headerHeight);

          ctx.strokeStyle = "#9ca3af";
          ctx.lineWidth = 1;
          ctx.strokeRect(x, tableY, columnWidth, headerHeight + bodyHeight);

          ctx.fillStyle = "#111827";
          ctx.font = "700 24px Arial, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(
            WEEKDAY_LABELS[parsed.getDay()] ?? "--",
            x + columnWidth / 2,
            tableY + 34,
          );

          ctx.fillStyle = "#4b5563";
          ctx.font = "600 19px Arial, sans-serif";
          ctx.fillText(formatDayMonth(date), x + columnWidth / 2, tableY + 65);

          const lines = wrappedNames[index];
          ctx.fillStyle = "#111827";
          ctx.font = `600 ${fontSize}px Arial, sans-serif`;
          ctx.textAlign = "left";

          if (lines.length === 0) {
            ctx.fillStyle = "#9ca3af";
            ctx.textAlign = "center";
            ctx.fillText("—", x + columnWidth / 2, tableY + headerHeight + 58);
          } else {
            let cursorY = tableY + headerHeight + 44;
            for (const line of lines) {
              ctx.fillText(line, x + innerPadding, cursorY);
              cursorY += lineHeight;
            }
          }
        });

        const link = document.createElement("a");
        link.download = `lich-lam-${formatFileDate(
          overview.period.start_date,
        )}_${formatFileDate(overview.period.end_date)}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
      } finally {
        setIsExporting(false);
      }
    };

    return (
      <button
        type="button"
        className="secondary-button schedule-export-button"
        onClick={handleExport}
        disabled={isExporting || totalAssignments === 0}
        title={
          totalAssignments === 0
            ? "Chưa có phân công để xuất ảnh"
            : "Xuất bảng lịch dạng PNG để gửi vào group"
        }
      >
        {isExporting ? "Đang tạo ảnh..." : "Xuất PNG"}
      </button>
    );
  },
);
