const DAY_FORMATTER = new Intl.DateTimeFormat(undefined, { weekday: "long" });
const HOUR_FORMATTER = new Intl.DateTimeFormat(undefined, {hour: "numeric", minute: "numeric", hour12:true});

export function formatTimestampToDate(timestamp: number): string {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  // Format as YYYY-MM-DD
  return date.toISOString().split('T')[0];
}

export function reformatDate(dateString: string): string {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-IE", {
    timeZone: "Europe/Dublin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";

  return `${year}-${month}-${day}`;
}

export function formatTimestampToDay(timestamp: number): string {
  let day = "";
  if (timestamp) {
    day = DAY_FORMATTER.format(timestamp);
  }
  return day;
}

export function formatTimestampToNumericHour(timestamp: number): string {
  let hour = "";
  if(timestamp){
    hour = HOUR_FORMATTER.format(timestamp);
  }

  return hour;
}

export const formatDateToLocal = (
  dateStr: string,
  locale: string = 'en-UK',
) => {
  const date = new Date(dateStr);
  const options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  };
  const formatter = new Intl.DateTimeFormat(locale, options);
  return formatter.format(date);
};

export const generatePagination = (currentPage: number, totalPages: number) => {
  // If the total number of pages is 7 or less,
  // display all pages without any ellipsis.
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  // If the current page is among the first 3 pages,
  // show the first 3, an ellipsis, and the last 2 pages.
  if (currentPage <= 3) {
    return [1, 2, 3, '...', totalPages - 1, totalPages];
  }

  // If the current page is among the last 3 pages,
  // show the first 2, an ellipsis, and the last 3 pages.
  if (currentPage >= totalPages - 2) {
    return [1, 2, '...', totalPages - 2, totalPages - 1, totalPages];
  }

  // If the current page is somewhere in the middle,
  // show the first page, an ellipsis, the current page and its neighbors,
  // another ellipsis, and the last page.
  return [
    1,
    '...',
    currentPage - 1,
    currentPage,
    currentPage + 1,
    '...',
    totalPages,
  ];
}


// lib/parseCoordinates.ts
export interface ParsedCoords {
  latitude: number;
  longitude: number;
}

function normalizeCoordText(raw: string): string {
  return raw
    .replace(/\u00a0/g, " ")
    .replace(/[º˚]/g, "°")
    .replace(/[′’ʼ]/g, "'")
    .replace(/[″”ˮ]/g, '"')
    .replace(/;/g, ",")
    .trim();
}

function dmsToDecimal(
  deg: number,
  min: number,
  sec: number,
  hemi: string
): number | null {
  if (!Number.isFinite(deg) || !Number.isFinite(min) || !Number.isFinite(sec)) {
    return null;
  }
  if (min < 0 || min >= 60 || sec < 0 || sec >= 60) return null;

  const sign = hemi === "S" || hemi === "W" ? -1 : 1;
  return sign * (Math.abs(deg) + min / 60 + sec / 3600);
}

function parseSingleDirectionalCoord(part: string): { axis: "lat" | "lon"; value: number } | null {
  const match = part.match(
    /^\s*([NSEW])?\s*(-?\d+(?:\.\d+)?)\s*(?:°|\s+)?\s*(?:(\d+(?:\.\d+)?)\s*(?:'|\s*))?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|s)?)?\s*([NSEW])?\s*$/i
  );
  if (!match) return null;

  const hemi = (match[1] ?? match[5] ?? "").toUpperCase();
  if (!hemi) return null;

  const axis: "lat" | "lon" = hemi === "N" || hemi === "S" ? "lat" : "lon";
  const deg = Number(match[2]);
  const min = match[3] ? Number(match[3]) : 0;
  const sec = match[4] ? Number(match[4]) : 0;

  const value = dmsToDecimal(deg, min, sec, hemi);
  if (value === null) return null;
  if (axis === "lat" && Math.abs(value) > 90) return null;
  if (axis === "lon" && Math.abs(value) > 180) return null;

  return { axis, value };
}

export function parseCoordinatesFromCell(cell?: string | null): ParsedCoords | null {
  if (!cell) return null;
  const text = normalizeCoordText(cell);

  const decimalMatch = text.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
  if (decimalMatch) {
    const latitude = Number(decimalMatch[1]);
    const longitude = Number(decimalMatch[2]);
    if (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180
    ) {
      return { latitude, longitude };
    }
  }

  const parts = text.includes(",")
    ? text.split(",").map((p) => p.trim()).filter(Boolean)
    : text.match(/(?:[NSEW]\s*)?\d+(?:\.\d+)?(?:°[^NSEW]*?)?[NSEW]/gi) ?? [];

  let latitude: number | null = null;
  let longitude: number | null = null;

  for (const part of parts) {
    const parsed = parseSingleDirectionalCoord(part);
    if (!parsed) continue;
    if (parsed.axis === "lat" && latitude === null) latitude = parsed.value;
    if (parsed.axis === "lon" && longitude === null) longitude = parsed.value;
  }

  return latitude !== null && longitude !== null ? { latitude, longitude } : null;
}