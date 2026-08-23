import type { ScheduleOverview, ScheduleShiftOverview } from "./types";

type ScheduleImageExportButtonProps = {
  overview: ScheduleOverview;
};

type ShiftRow = {
  key: string;
  name: string;
  startTime: string;
  endTime: string;
  shiftsByDate: Map<string, ScheduleShiftOverview>;
};

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDateOnly(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildDateRange(startDate: string, endDate: string): string[] {
  const result: string[] = [];
  const cursor = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);

  while (cursor <= end) {
    result.push(formatDateOnly(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return result;
}

function getWeekdayTitle(value: string): string {
  const day = parseDateOnly(value).getDay();
  switch (day) {
    case 0:
      return "CHỦ NHẬT";
    case 1:
      return "THỨ 2";
    case 2:
      return "THỨ 3";
    case 3:
      return "THỨ 4";
    case 4:
      return "THỨ 5";
    case 5:
      return "THỨ 6";
    case 6:
      return "THỨ 7";
    default:
      return "";
  }
}

function getDayMonth(value: string): string {
  const date = parseDateOnly(value);
  return `${String(date.getDate()).padStart(2, "0")}-${String(
    date.getMonth() + 1,
  ).padStart(2, "0")}`;
}

function formatTime(value: string): string {
  return value.slice(0, 5);
}

function displayName(fullName: string | null, email: string): string {
  return fullName?.trim() || email;
}

function formatPeriodRange(startDate: string, endDate: string): string {
  return `${getDayMonth(startDate)} - ${getDayMonth(endDate)}`;
}

function getRows(shifts: ScheduleShiftOverview[]): ShiftRow[] {
  const rowMap = new Map<string, ShiftRow>();

  for (const shift of shifts) {
    const key = `${shift.start_time}|${shift.end_time}|${shift.name}`;
    const row =
      rowMap.get(key) ??
      ({
        key,
        name: shift.name,
        startTime: shift.start_time,
        endTime: shift.end_time,
        shiftsByDate: new Map<string, ScheduleShiftOverview>(),
      } satisfies ShiftRow);

    row.shiftsByDate.set(shift.shift_date, shift);
    rowMap.set(key, row);
  }

  return [...rowMap.values()].sort((left, right) => {
    const timeCompare = left.startTime.localeCompare(right.startTime);
    if (timeCompare !== 0) return timeCompare;
    return left.name.localeCompare(right.name, "vi");
  });
}

function downloadCanvas(canvas: HTMLCanvasElement, fileName: string) {
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = fileName;
  link.click();
}

function drawCenteredLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  y: number,
  width: number,
  height: number,
  lineHeight: number,
) {
  const totalTextHeight = Math.max(lines.length, 1) * lineHeight;
  let cursorY = y + (height - totalTextHeight) / 2 + lineHeight * 0.82;

  for (const line of lines) {
    ctx.fillText(line, x + width / 2, cursorY);
    cursorY += lineHeight;
  }
}

export function ScheduleImageExportButton({
  overview,
}: ScheduleImageExportButtonProps) {
  const handleExport = () => {
    const dates = buildDateRange(
      overview.period.start_date,
      overview.period.end_date,
    );
    const rows = getRows(overview.shifts);

    if (dates.length === 0 || rows.length === 0) {
      window.alert("Kỳ này chưa có dữ liệu để xuất ảnh.");
      return;
    }

    const margin = 36;
    const titleHeight = 90;
    const tableTopGap = 18;
    const dayColumnWidth = 180;
    const shiftColumnWidth = 210;
    const headerTitleHeight = 54;
    const headerDateHeight = 34;
    const headerTotalHeight = headerTitleHeight + headerDateHeight;
    const lineHeight = 28;
    const cellPadding = 14;
    const minRowHeight = 86;

    const rowHeights = rows.map((row) => {
      let maxLines = 1;

      for (const date of dates) {
        const shift = row.shiftsByDate.get(date);
        const lineCount = Math.max(shift?.assignments.length ?? 0, 1);
        if (lineCount > maxLines) maxLines = lineCount;
      }

      return Math.max(minRowHeight, cellPadding * 2 + maxLines * lineHeight);
    });

    const tableWidth = dayColumnWidth * dates.length + shiftColumnWidth;
    const totalHeight =
      margin +
      titleHeight +
      tableTopGap +
      headerTotalHeight +
      rowHeights.reduce((sum, current) => sum + current, 0) +
      margin;
    const totalWidth = margin * 2 + tableWidth;

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = totalWidth * scale;
    canvas.height = totalHeight * scale;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      window.alert("Trình duyệt không hỗ trợ xuất ảnh lịch.");
      return;
    }

    ctx.scale(scale, scale);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, totalWidth, totalHeight);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";

    // Title
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 34px Arial, sans-serif";
    ctx.fillText("LỊCH LÀM VIỆC", totalWidth / 2, margin + 8);

    ctx.fillStyle = "#475569";
    ctx.font = "600 18px Arial, sans-serif";
    ctx.fillText(
      formatPeriodRange(overview.period.start_date, overview.period.end_date),
      totalWidth / 2,
      margin + 42,
    );

    // Table outer coordinates
    const tableX = margin;
    let currentY = margin + titleHeight + tableTopGap;

    // Header row: titles and date row styling.
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 1.25;

    dates.forEach((date, index) => {
      const x = tableX + index * dayColumnWidth;
      // Title header
      ctx.fillStyle = "#c9ddf3";
      ctx.fillRect(x, currentY, dayColumnWidth, headerTitleHeight);
      ctx.strokeRect(x, currentY, dayColumnWidth, headerTitleHeight);

      ctx.fillStyle = "#0f172a";
      ctx.font = "700 20px Arial, sans-serif";
      drawCenteredLines(
        ctx,
        [getWeekdayTitle(date)],
        x,
        currentY,
        dayColumnWidth,
        headerTitleHeight,
        20,
      );

      // Date header
      ctx.fillStyle = "#e8eef6";
      ctx.fillRect(
        x,
        currentY + headerTitleHeight,
        dayColumnWidth,
        headerDateHeight,
      );
      ctx.strokeRect(
        x,
        currentY + headerTitleHeight,
        dayColumnWidth,
        headerDateHeight,
      );

      ctx.fillStyle = "#475569";
      ctx.font = "700 16px Arial, sans-serif";
      drawCenteredLines(
        ctx,
        [getDayMonth(date)],
        x,
        currentY + headerTitleHeight,
        dayColumnWidth,
        headerDateHeight,
        16,
      );
    });

    const shiftColumnX = tableX + dayColumnWidth * dates.length;
    ctx.fillStyle = "#efe3b6";
    ctx.fillRect(
      shiftColumnX,
      currentY,
      shiftColumnWidth,
      headerTitleHeight + headerDateHeight,
    );
    ctx.strokeRect(
      shiftColumnX,
      currentY,
      shiftColumnWidth,
      headerTitleHeight + headerDateHeight,
    );
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 20px Arial, sans-serif";
    drawCenteredLines(
      ctx,
      ["CA LÀM"],
      shiftColumnX,
      currentY,
      shiftColumnWidth,
      headerTitleHeight + headerDateHeight,
      20,
    );

    currentY += headerTotalHeight;

    rows.forEach((row, rowIndex) => {
      const rowHeight = rowHeights[rowIndex];

      dates.forEach((date, dateIndex) => {
        const x = tableX + dateIndex * dayColumnWidth;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x, currentY, dayColumnWidth, rowHeight);
        ctx.strokeRect(x, currentY, dayColumnWidth, rowHeight);

        const shift = row.shiftsByDate.get(date);
        const names =
          shift && shift.assignments.length > 0
            ? [...shift.assignments]
                .sort((a, b) =>
                  displayName(a.full_name, a.email).localeCompare(
                    displayName(b.full_name, b.email),
                    "vi",
                  ),
                )
                .map((assignment) =>
                  displayName(assignment.full_name, assignment.email),
                )
            : ["-"];

        ctx.fillStyle =
          shift && shift.assignments.length > 0 ? "#111827" : "#94a3b8";
        ctx.font =
          shift && shift.assignments.length > 0
            ? "600 15px Arial, sans-serif"
            : "600 15px Arial, sans-serif";
        drawCenteredLines(
          ctx,
          names,
          x + 8,
          currentY + 6,
          dayColumnWidth - 16,
          rowHeight - 12,
          lineHeight,
        );
      });

      ctx.fillStyle = "#f7efd0";
      ctx.fillRect(shiftColumnX, currentY, shiftColumnWidth, rowHeight);
      ctx.strokeRect(shiftColumnX, currentY, shiftColumnWidth, rowHeight);
      ctx.fillStyle = "#0f172a";
      ctx.font = "700 18px Arial, sans-serif";
      drawCenteredLines(
        ctx,
        [
          row.name.toUpperCase(),
          `(${formatTime(row.startTime)} - ${formatTime(row.endTime)})`,
        ],
        shiftColumnX + 8,
        currentY + 4,
        shiftColumnWidth - 16,
        rowHeight - 8,
        24,
      );

      currentY += rowHeight;
    });

    const fileName = `lich-lam-${overview.period.start_date}-${overview.period.end_date}.png`;
    downloadCanvas(canvas, fileName);
  };

  return (
    <button type="button" className="secondary-button" onClick={handleExport}>
      Xuất PNG dạng bảng
    </button>
  );
}
