/// components/LighthouseArticles.tsx
import { getMatchingLighthouseTableRows } from "@/app/lib/fetchLighthouseList";

interface WikiList {
  title: string;
  link: string;
  snippet: string;
  image?: string;
}

interface LighthouseWikiListProps {
  lighthouseName: string;
  country?: string;
  listPage?: string;
}

const USER_AGENT = "LighthousesApp/1.0 (https://github.com/OWNER/REPO)";

export default async function LighthouseWikiList({
  lighthouseName,
  country,
  listPage = "List_of_lighthouses_in_Ireland",
}: LighthouseWikiListProps) {
  const trimmedName = lighthouseName.trim();
  if (!trimmedName) {
    return <p className="p-4">No lighthouse name provided.</p>;
  }

  const baseName = trimmedName.replace(/\s+lighthouse$/i, "").trim();
  const normalizedCountry = country?.trim() || "";
  const strictQuery = normalizedCountry
    ? `intitle:"${baseName}" intitle:lighthouse ${normalizedCountry}`
    : `intitle:"${baseName}" intitle:lighthouse`;

  try {
    const searchUrl = new URL("https://en.wikipedia.org/w/api.php");
    searchUrl.searchParams.set("action", "query");
    searchUrl.searchParams.set("generator", "search");
    searchUrl.searchParams.set("gsrsearch", strictQuery);
    searchUrl.searchParams.set("gsrnamespace", "0");
    searchUrl.searchParams.set("gsrlimit", "5");
    searchUrl.searchParams.set("prop", "extracts|pageimages|info");
    searchUrl.searchParams.set("exintro", "1");
    searchUrl.searchParams.set("explaintext", "1");
    searchUrl.searchParams.set("exsentences", "2");
    searchUrl.searchParams.set("piprop", "thumbnail");
    searchUrl.searchParams.set("pithumbsize", "300");
    searchUrl.searchParams.set("inprop", "url");
    searchUrl.searchParams.set("format", "json");

    const [searchRes, tableRows] = await Promise.all([
      fetch(searchUrl.toString(), {
        cache: "no-store",
        headers: {
          "User-Agent": USER_AGENT,
        },
      }),
      getMatchingLighthouseTableRows(baseName, listPage),
    ]);

    let lighthouseList: WikiList[] = [];
    if (searchRes.status === 429) {
      console.error("Wikipedia API rate limit exceeded");
    } else if (searchRes.ok) {
      const data = await searchRes.json();
      const pages = Object.values(data.query?.pages ?? {}) as any[];
      lighthouseList = pages
        .map((page) => ({
          title: page.title ?? "",
          link: page.fullurl ?? "",
          snippet: page.extract ?? "",
          image: page.thumbnail?.source,
        }))
        .filter((item) => {
          const text = `${item.title} ${item.snippet}`.toLowerCase();
          const hasLighthouseSignal =
            text.includes("lighthouse") ||
            text.includes("beacon") ||
            text.includes("light station");
          if (!hasLighthouseSignal) return false;

          if (!normalizedCountry) return true;
          const lowerCountry = normalizedCountry.toLowerCase();
          if (lowerCountry === "ireland") {
            return text.includes("ireland") || text.includes("irish");
          }
          return text.includes(lowerCountry);
        })
        .slice(0, 2);
    }

    if (!lighthouseList.length && !tableRows.length) {
      const scopeLabel = normalizedCountry ? `${normalizedCountry} ` : "";
      return (
        <p className="p-4">
          No {scopeLabel}lighthouse articles or table entries found for{" "}
          {trimmedName}.
        </p>
      );
    }

    const listTitle = listPage.replace(/_/g, " ");

    return (
      <div className="space-y-4">
        {lighthouseList.map((article) => (
          <div
            key={article.link}
            className="border p-3 rounded-lg shadow-sm flex gap-4"
          >
            {article.image && (
              <img
                src={article.image}
                alt={article.title}
                className="w-24 h-16 object-cover rounded"
              />
            )}
            <div>
              <a
                href={article.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline font-medium"
              >
                {article.title}
              </a>
              {article.snippet && (
                <p className="text-gray-700 text-sm mt-1">{article.snippet}</p>
              )}
            </div>
          </div>
        ))}

        {tableRows.length > 0 && (
          <div className="border p-3 rounded-lg shadow-sm space-y-2">
            <p className="text-sm font-medium text-gray-800">
              From {listTitle}
            </p>
            {tableRows.map((row, idx) => (
              <div key={`${row.link}-${idx}`} className="text-sm text-gray-700">
                <a
                  href={row.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline font-medium"
                >
                  {row.name}
                </a>
                {row.cells.length > 1 && (
                  <span className="ml-2 text-gray-600">
                    {row.cells.slice(1).join(" · ")}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  } catch (err: any) {
    return (
      <p className="p-4 text-red-500">
        Error fetching lighthouse details: {err?.message ?? "Unknown error"}
      </p>
    );
  }
}