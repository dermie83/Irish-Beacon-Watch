import { fileURLToPath } from "node:url";
import { writeFileSync } from "node:fs";
import {
  extractLinkedLighthouseTitles,
  type ListEntry,
} from "./fetchLighthouseList";
import { parseCoordinatesFromCell } from "./utils";

export interface PlaceholderLighthouse {
  name: string;
  latitude: number | null;
  longitude: number | null;
  abovewater: number | null;
  towerheight: number | null;
  range_w: number | null;
  range_r: number | null;
  coast: string | null;
  county: string | null;
  constructed: string | null;
  currentdate: string;
  image_url: string | null;
  country: string;
}

export interface County {
  name: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
}

function findHeaderIndex(headers: string[], patterns: RegExp[]): number {
  const normalized = headers.map((h) =>
    h.toLowerCase().replace(/\s+/g, " ").trim()
  );
  for (const pattern of patterns) {
    const idx = normalized.findIndex((h) => pattern.test(h));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseLeadingNumber(value?: string): number | null {
  if (!value) return null;
  const match = value.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

function parseTextCell(value?: string): string | null {
  if (!value) return null;
  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned : null;
}

function parseConstructedDate(value?: string): string | null {
  if (!value) return null;
  const yearMatch = value.match(/\b(1[6-9]\d\d|20\d\d)\b/);
  return yearMatch ? `${yearMatch[1]}-01-01` : null;
}

function parseRanges(rangeCell?: string): {
  range_w: number | null;
  range_r: number | null;
} {
  if (!rangeCell) return { range_w: null, range_r: null };

  const whiteMatch = rangeCell.match(
    /(?:w(?:hite)?|nominal)?\s*(\d+(?:\.\d+)?)\s*nmi/i
  );
  const redMatch = rangeCell.match(/r(?:ed)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*nmi/i);
  const fallback = parseLeadingNumber(rangeCell);

  return {
    range_w: whiteMatch ? Number(whiteMatch[1]) : fallback,
    range_r: redMatch ? Number(redMatch[1]) : null,
  };
}

function slugifyImageName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+lighthouse$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function inferCountryFromListPage(listPage: string): string {
  const match = listPage.match(/^List_of_lighthouses_in_(.+)$/);
  return match ? match[1].replace(/_/g, " ") : "Unknown";
}

function hasValidCoords(
  lat: number | null | undefined,
  lon: number | null | undefined
): lat is number {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  );
}

export function extractDistinctCounties(
  lighthouses: PlaceholderLighthouse[]
): County[] {
  const byCounty = new Map<string, County>();

  for (const lh of lighthouses) {
    const rawCounty = lh.county?.trim();
    if (!rawCounty) continue;

    const key = rawCounty.toLowerCase();
    const valid = hasValidCoords(lh.latitude, lh.longitude);
    const existing = byCounty.get(key);

    if (!existing) {
      byCounty.set(key, {
        name: rawCounty,
        country: lh.country,
        latitude: valid ? lh.latitude : null,
        longitude: valid ? lh.longitude : null,
      });
      continue;
    }

    if (!hasValidCoords(existing.latitude, existing.longitude) && valid) {
      existing.latitude = lh.latitude;
      existing.longitude = lh.longitude;
    }
  }

  return Array.from(byCounty.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
}

export function mapEntryToPlaceholderLighthouse(
  entry: ListEntry,
  options: {
    country: string;
    currentdate: string;
    imagePathPrefix?: string | null;
  }
): PlaceholderLighthouse {
  const { headers, cells } = entry;

  const coordIdx = findHeaderIndex(headers, [/coordinates/, /location/]);
  const focalIdx = findHeaderIndex(headers, [/focal height/, /above water/]);
  const towerIdx = findHeaderIndex(headers, [/tower height/]);
  const rangeIdx = findHeaderIndex(headers, [/^range$/]);
  const countyIdx = findHeaderIndex(headers, [
    /\bstate\b/,
    /\bcounty\b/,
    /\bprovince\b/,
    /\bregion\b/,
  ]);
  const builtIdx = findHeaderIndex(headers, [
    /year built/,
    /^built$/,
    /constructed/,
  ]);

  const coords =
    coordIdx >= 0 ? parseCoordinatesFromCell(cells[coordIdx]) : null;
  const { range_w, range_r } = parseRanges(
    rangeIdx >= 0 ? cells[rangeIdx] : undefined
  );

  const prefix =
    options.imagePathPrefix === undefined
      ? "/lighthouses"
      : options.imagePathPrefix;
  const slug = slugifyImageName(entry.rowName);
  const image_url = prefix && slug ? `${prefix}/${slug}.jpg` : null;

  return {
    name: entry.rowName,
    latitude: coords?.latitude ?? null,
    longitude: coords?.longitude ?? null,
    abovewater: focalIdx >= 0 ? parseLeadingNumber(cells[focalIdx]) : null,
    towerheight: towerIdx >= 0 ? parseLeadingNumber(cells[towerIdx]) : null,
    range_w,
    range_r,
    coast: entry.waterBody,
    county: countyIdx >= 0 ? parseTextCell(cells[countyIdx]) : null,
    constructed: builtIdx >= 0 ? parseConstructedDate(cells[builtIdx]) : null,
    currentdate: options.currentdate,
    image_url,
    country: options.country,
  };
}

export async function fetchPlaceholderLighthousesFromWiki(options: {
  listPage: string;
  country?: string;
  currentdate?: string;
  imagePathPrefix?: string | null;
}): Promise<PlaceholderLighthouse[]> {
  const country = options.country ?? inferCountryFromListPage(options.listPage);
  const currentdate = options.currentdate ?? new Date().toISOString();

  const entries = await extractLinkedLighthouseTitles(options.listPage);
  return entries.map((entry) =>
    mapEntryToPlaceholderLighthouse(entry, {
      country,
      currentdate,
      imagePathPrefix: options.imagePathPrefix,
    })
  );
}

const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  const listPage = process.argv[2];
  if (!listPage) {
    console.error(
      "Usage: pnpm dlx tsx <file> <List_of_lighthouses_in_Country> [Country]"
    );
    process.exit(1);
  }
  const country = process.argv[3];

  fetchPlaceholderLighthousesFromWiki({ listPage, country })
    .then((rows) => {
      const counties = extractDistinctCounties(rows);
      const label = rows[0]?.country ?? country ?? "Unknown";

      writeFileSync("lighthouses.json", JSON.stringify(rows, null, 2), "utf8");
      writeFileSync("counties.json", JSON.stringify(counties, null, 2), "utf8");

      console.log(
        `Saved ${rows.length} rows and ${counties.length} counties for ${label} to lighthouses.json and counties.json`
      );
      console.log(JSON.stringify(rows.slice(0, 5), null, 2));
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}