// scripts/stage1Preview.ts
import * as cheerio from "cheerio";

const WIKI_API = "https://en.wikipedia.org/w/api.php";
const DEFAULT_LIST_PAGE = "List_of_lighthouses_in_England";
const USER_AGENT = "IrishLighthousesPipeline/1.0 (https://github.com/OWNER/REPO)";

export interface ListEntry {
  rowName: string;
  region: string | null;
  waterBody: string | null;
  wikiTitle: string | null;
  listUrl: string;
  headers: string[];
  cells: string[];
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
  table: cheerio.Element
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
  listPage: string = DEFAULT_LIST_PAGE
): Promise<ListEntry[]> {
  const url = new URL(WIKI_API);
  url.searchParams.set("action", "parse");
  url.searchParams.set("page", listPage);
  url.searchParams.set("prop", "text");
  url.searchParams.set("format", "json");
  url.searchParams.set("formatversion", "2");

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!res.ok) {
    throw new Error(`Stage 1 parse failed for ${listPage}: HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    parse?: { text?: string };
    error?: { info?: string };
  };
  if (data.error?.info) {
    throw new Error(`Wikipedia API error for ${listPage}: ${data.error.info}`);
  }

  const html = data.parse?.text;
  if (!html) {
    throw new Error(`Stage 1 returned no HTML content for ${listPage}`);
  }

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

        // Skip rows that are purely header cells
        if (cellEls.filter("th").length === cellEls.length) return;

        const cells = cellEls
        .map((___, el) => {
            const clone = $(el).clone();
            clone.find("style, script, .mw-parser-output, .rt-commentedText").remove();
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

        // Pull the article link from the Name column first; avoid the Image column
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
          listUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(listPage)}`,
          headers: colMap.headers,
          cells,
        });
      });
  });

  return entries;
}

async function main() {
  // Pass any Wikipedia page title as a CLI argument, or default to Ireland
  const targetPage = process.argv[2] ?? DEFAULT_LIST_PAGE;
  const entries = await extractLinkedLighthouseTitles(targetPage);

  const total = entries.length;
  const withWikiTitle = entries.filter((e) => e.wikiTitle !== null).length;
  const withRegion = entries.filter((e) => e.region !== null).length;
  const withWaterBody = entries.filter((e) => e.waterBody !== null).length;

  console.log(`\nPage: ${targetPage}`);
  console.log(
    `Extracted ${total} entries | wikiTitle: ${withWikiTitle} | region: ${withRegion} | waterBody: ${withWaterBody}`
  );

  // Show unique header layouts across tables on this page
  const uniqueHeaders = Array.from(
    new Set(entries.map((e) => JSON.stringify(e.headers)))
  ).map((h) => JSON.parse(h) as string[]);
  console.log("Detected table headers:", uniqueHeaders);

  console.log("\nSample rows:", JSON.stringify(entries.slice(0, 5), null, 2));

  const unlinked = entries.filter((e) => e.wikiTitle === null).slice(0, 3);
  if (unlinked.length > 0) {
    console.log("\nSample unlinked rows:", JSON.stringify(unlinked, null, 2));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});