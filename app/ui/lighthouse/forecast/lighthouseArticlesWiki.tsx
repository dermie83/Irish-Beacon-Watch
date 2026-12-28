// components/LighthouseArticles.tsx
import { getMatchingLighthouseTableRows } from "@/app/lib/irishLighthouseTable";

interface Article {
  title: string;
  link: string;
  snippet: string;
  image?: string;
}

interface LighthouseArticlesProps {
  lighthouseName: string;
}

export default async function LighthouseArticles1({
  lighthouseName,
}: LighthouseArticlesProps) {
  const trimmedName = lighthouseName.trim();
  if (!trimmedName) {
    return <p className="p-4">No lighthouse name provided.</p>;
  }

  const baseName = trimmedName.replace(/\s+lighthouse$/i, "").trim();
  const strictQuery = `intitle:"${baseName}" intitle:lighthouse Ireland`;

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
          "User-Agent": "IrishLighthousesApp/1.0 (https://github.com/OWNER/REPO)",
        },
      }),
      getMatchingLighthouseTableRows(baseName),
    ]);

    let articles: Article[] = [];
    if (searchRes.status === 429) {
      console.error("Wikipedia API rate limit exceeded");
    } else if (searchRes.ok) {
      const data = await searchRes.json();
      const pages = Object.values(data.query?.pages ?? {}) as any[];
      articles = pages
        .map((page) => ({
          title: page.title ?? "",
          link: page.fullurl ?? "",
          snippet: page.extract ?? "",
          image: page.thumbnail?.source,
        }))
        .filter((article) => {
          const text = `${article.title} ${article.snippet}`.toLowerCase();
          return (
            text.includes("lighthouse") &&
            (text.includes("ireland") || text.includes("irish"))
          );
        })
        .slice(0, 2);
    }

    if (!articles.length && !tableRows.length) {
      return (
        <p className="p-4">
          No Irish lighthouse articles or table entries found for {trimmedName}.
        </p>
      );
    }

    return (
      <div className="space-y-4">
        {articles.map((article) => (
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
              From List of lighthouses in Ireland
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
        Error fetching articles: {err?.message ?? "Unknown error"}
      </p>
    );
  }
}