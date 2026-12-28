// lib/irishLighthouseTable.ts
import * as cheerio from "cheerio";

export interface LighthouseTableRow {
  name: string;
  cells: string[];
  link?: string;
}

const LIST_PAGE = "List_of_lighthouses_in_Ireland";

export async function getMatchingLighthouseTableRows(
  lighthouseName: string
): Promise<LighthouseTableRow[]> {
  const needle = lighthouseName.trim().toLowerCase();
  if (!needle) return [];

  const apiUrl = new URL("https://en.wikipedia.org/w/api.php");
  apiUrl.searchParams.set("action", "parse");
  apiUrl.searchParams.set("page", LIST_PAGE);
  apiUrl.searchParams.set("prop", "text");
  apiUrl.searchParams.set("format", "json");
  apiUrl.searchParams.set("formatversion", "2");

  const res = await fetch(apiUrl.toString(), {
    next: { revalidate: 86400 },
    headers: {
      // Replace with your real repo or deployed URL
      "User-Agent": "IrishLighthousesApp/1.0 (https://github.com/OWNER/REPO)",
    },
  });

  if (!res.ok) {
    throw new Error(`Wikipedia parse API error (${res.status})`);
  }

  const data = await res.json();
  const html: string | undefined = data?.parse?.text;
  if (!html) return [];

  const $ = cheerio.load(html);
  const matches: LighthouseTableRow[] = [];

  $("table.wikitable").each((_, table) => {
    $(table)
      .find("tbody > tr")
      .each((__, tr) => {
        const cellEls = $(tr).children("th, td");
        if (cellEls.length === 0) return;

        const cells = cellEls
          .map((___, el) => $(el).text().replace(/\s+/g, " ").trim())
          .get();

        const firstLinkHref = cellEls.first().find("a[href]").first().attr("href");
        const link =
          firstLinkHref && firstLinkHref.startsWith("/wiki/")
            ? `https://en.wikipedia.org${firstLinkHref}`
            : `https://en.wikipedia.org/wiki/${LIST_PAGE}`;

        const rowText = cells.join(" ").toLowerCase();
        if (rowText.includes(needle)) {
          matches.push({
            name: cells[0] || lighthouseName,
            cells,
            link,
          });
        }
      });
  });

  return matches;
}