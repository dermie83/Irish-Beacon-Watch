// lib/fetchLighthouseList.ts
import * as cheerio from "cheerio";
import type { Element } from "domhandler";

const WIKI_API = "https://en.wikipedia.org/w/api.php";
const USER_AGENT = "LighthousesApp/1.0 (https://github.com/OWNER/REPO)";

export interface ListEntry {
  rowName: string;
  region: string | null;
  waterBody: string | null;
  wikiTitle: string | null;
  listUrl: string;
  headers: string[];
  cells: string[];
}

export interface LighthouseTableRow extends ListEntry {
  name: string;
  link?: string;
}

interface TableColumnMap {
  headers: string[];
  nameCol: number;
  imageCol: number;
  regionCol: number | null;
  waterBodyCol: number | null;
}

function normalizeHeader(text: string): string {
  return text
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function parseWikiTitleFromHref(href?: string): string | null {
  if (!href || !href.startsWith("/wiki/")) return null;
  if (href.includes("action=edit") || href.includes("#")) return null;

  const rawSlug = href.slice("/wiki/".length);
  const decoded = decodeURIComponent(rawSlug).replace(/_/g, " ").trim();

  // Skip non-article namespaces (File:, Category:, Wikipedia:, etc.)
  if (!decoded || /^[A-Za-z0-9_ ]+:/.test(decoded)) return null;
  return decoded;
}

function detectTableColumns(
  $: cheerio.CheerioAPI,
  table: Element
): TableColumnMap {
  const headerRow = $(table)
    .find("tr")
    .filter((_, tr) => $(tr).children("th").length > 0)
    .first();

  const headers: string[] = [];
  headerRow.children("th").each((_, th) => {
    const label = $(th)
      .text()
      .replace(/\[[^\]]*\]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    const colspan = Number($(th).attr("colspan") || "1");
    const count = Number.isFinite(colspan) && colspan > 0 ? colspan : 1;
    for (let i = 0; i < count; i++) {
      headers.push(label);
    }
  });

  const normalized = headers.map(normalizeHeader);

  const nameIdx = normalized.findIndex((h) =>
    /^(name|lighthouse|station)(\s|$)/.test(h)
  );
  const imageIdx = normalized.findIndex((h) => /^(image|photo|picture)/.test(h));
  const regionIdx = normalized.findIndex((h) =>
    /(state|county|province|area|community)/.test(h)
  );
  const waterBodyIdx = normalized.findIndex((h) =>
    /(water\s*body|body\s*of\s*water)/.test(h)
  );

  return {
    headers,
    nameCol: nameIdx >= 0 ? nameIdx : 0,
    imageCol: imageIdx >= 0 ? imageIdx : 1,
    regionCol: regionIdx >= 0 ? regionIdx : null,
    waterBodyCol: waterBodyIdx >= 0 ? waterBodyIdx : null,
  };
}

function isHeaderRow(cells: string[], headers: string[]): boolean {
  if (!headers.length || !cells.length) return false;
  const comparable = Math.min(cells.length, headers.length);
  let matches = 0;
  for (let i = 0; i < comparable; i++) {
    if (normalizeHeader(cells[i]) === normalizeHeader(headers[i])) {
      matches++;
    }
  }
  return matches >= Math.min(2, comparable);
}

export async function extractLinkedLighthouseTitles(
  listPage: string
): Promise<ListEntry[]> {
  const trimmedPage = listPage.trim();
  if (!trimmedPage) {
    throw new Error("listPage is required");
  }

  const apiUrl = new URL(WIKI_API);
  apiUrl.searchParams.set("action", "parse");
  apiUrl.searchParams.set("page", trimmedPage);
  apiUrl.searchParams.set("prop", "text");
  apiUrl.searchParams.set("format", "json");
  apiUrl.searchParams.set("formatversion", "2");

  const res = await fetch(apiUrl.toString(), {
    next: { revalidate: 86400 },
    headers: {
      "User-Agent": USER_AGENT,
    },
  });

  if (!res.ok) {
    throw new Error(
      `Wikipedia parse API error (${res.status}) for ${trimmedPage}`
    );
  }

  const data = (await res.json()) as {
    parse?: { text?: string };
    error?: { info?: string };
  };
  if (data.error?.info) {
    throw new Error(
      `Wikipedia API error for ${trimmedPage}: ${data.error.info}`
    );
  }

  const html = data.parse?.text;
  if (!html) return [];

  const $ = cheerio.load(html);
  const entries: ListEntry[] = [];
  const seenTitles = new Set<string>();

  $("table.wikitable").each((_, table) => {
    const colMap = detectTableColumns($, table);

    $(table)
      .find("tr")
      .each((__, tr) => {
        const cellEls = $(tr).children("th, td");
        if (cellEls.length === 0) return;
        if (cellEls.filter("th").length === cellEls.length) return;

        const cells = cellEls
          .map((___, el) => {
            const clone = $(el).clone();
            clone
              .find("style, script, .mw-parser-output, .rt-commentedText")
              .remove();
            clone.find("br").replaceWith(" ");
            return clone
              .text()
              .replace(/\[[^\]]*\]/g, "")
              .replace(/\s+/g, " ")
              .trim();
          })
          .get();

        if (cells.every((c) => !c)) return;
        if (isHeaderRow(cells, colMap.headers)) return;

        const rowName = (cells[colMap.nameCol] ?? cells[0] ?? "").trim();
        if (!rowName) return;

        const region =
          colMap.regionCol !== null
            ? (cells[colMap.regionCol] ?? "").trim() || null
            : null;

        const waterBody =
          colMap.waterBodyCol !== null
            ? (cells[colMap.waterBodyCol] ?? "").trim() || null
            : null;

        let wikiTitle: string | null = null;
        const nameLink = cellEls
          .eq(colMap.nameCol)
          .find("a[href]")
          .first()
          .attr("href");
        wikiTitle = parseWikiTitleFromHref(nameLink);

        if (!wikiTitle) {
          for (let i = 0; i < cellEls.length; i++) {
            if (i === colMap.imageCol) continue;
            const candidate = parseWikiTitleFromHref(
              cellEls.eq(i).find("a[href]").first().attr("href")
            );
            if (candidate) {
              wikiTitle = candidate;
              break;
            }
          }
        }

        const dedupeKey = (wikiTitle ?? rowName).toLowerCase();
        if (seenTitles.has(dedupeKey)) return;
        seenTitles.add(dedupeKey);

        entries.push({
          rowName,
          region,
          waterBody,
          wikiTitle,
          listUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(trimmedPage)}`,
          headers: colMap.headers,
          cells,
        });
      });
  });

  return entries;
}

export async function getMatchingLighthouseTableRows(
  lighthouseName: string,
  listPage: string
): Promise<LighthouseTableRow[]> {
  const needle = lighthouseName.trim().toLowerCase();
  if (!needle) return [];

  const entries = await extractLinkedLighthouseTitles(listPage);

  return entries
    .filter((entry) => {
      const haystack = [
        entry.rowName,
        entry.wikiTitle ?? "",
        entry.region ?? "",
        entry.waterBody ?? "",
        ...entry.cells,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    })
    .map((entry) => ({
      ...entry,
      name: entry.rowName || lighthouseName,
      link: entry.wikiTitle
        ? `https://en.wikipedia.org/wiki/${encodeURIComponent(
            entry.wikiTitle.replace(/ /g, "_")
          )}`
        : entry.listUrl,
    }));
}