interface Article {
  title: string;
  link: string;
  snippet: string;
  image?: string;
}

interface LighthouseArticlesProps {
  lighthouseName: string;
}

// Server Component in Next.js 13+
export default async function LighthouseArticles1({
  lighthouseName,
}: LighthouseArticlesProps) {
  const trimmedName = lighthouseName.trim();
  if (!trimmedName) {
    return <p className="p-4">No lighthouse name provided.</p>;
  }

  const apiKey = process.env.GOOGLE_API_KEY;
  const cx = process.env.GOOGLE_SEARCH_ENGINE_ID;
  if (!apiKey || !cx) {
    return (
      <p className="p-4 text-red-500">
        Missing Google Search configuration in environment variables.
      </p>
    );
  }

  const url = new URL("https://www.googleapis.com/customsearch/v1");
  url.searchParams.set("key", apiKey);
  url.searchParams.set("cx", cx);
  url.searchParams.set("q", `${trimmedName} lighthouse in Ireland`);
  url.searchParams.set("num", "2");

  try {
    const res = await fetch(url.toString(), { cache: "no-store" });

    if (res.status === 429) {
      console.error("Google Custom Search rate limit exceeded");
      return (
        <p className="p-4 text-yellow-600">
          Daily API request limit exceeded. Please try again later.
        </p>
      );
    }

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Google API error (${res.status}): ${text}`);
    }

    const data = await res.json();

    const articles: Article[] = (data.items ?? []).map((item: any) => ({
      title: item.title,
      link: item.link,
      snippet: item.snippet,
      image: item.pagemap?.cse_image?.[0]?.src,
    }));

    if (!articles.length) {
      return (
        <p className="p-4">No recent articles found for {trimmedName}.</p>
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




// // components/LighthouseArticles.tsx
// interface Article {
//   title: string;
//   link: string;
//   snippet: string;
//   image?: string;
// }

// interface LighthouseArticlesProps {
//   lighthouseName: string;
// }

// // Server Component in Next.js 13+
// export default async function LighthouseArticles1({ lighthouseName }: LighthouseArticlesProps) {
//   if (!lighthouseName) {
//     return <p className="p-4">No lighthouse name provided.</p>;
//   }

//   // Encode the search query
//   const query = encodeURIComponent(lighthouseName + " lighthouse in Ireland");

//   try {
//     // Call Google Custom Search API
//     const res = await fetch(
//       `https://www.googleapis.com/customsearch/v1?key=${process.env.GOOGLE_API_KEY}&cx=${process.env.GOOGLE_SEARCH_ENGINE_ID}&q=${query}&num=2`,
//       { cache: "no-store" } // SSR always fresh
//     );

//     // 🧭 Handle 429 Too Many Requests
//     if (res.status === 429) {
//       console.error("Limit exceeded");
//       return (
//         <p className="p-4 text-yellow-600">
//           Daily API request limit exceeded. Please try again later.
//         </p>
//       );
//     }

//     if (!res.ok) {
//       const text = await res.text();
//       throw new Error(`Google API error: ${text}`);
//     }

//     const data = await res.json();
//     // console.log("Google API response data:", data);

//     const articles: Article[] = (data.items || []).map((item: any) => ({
//       title: item.title,
//       link: item.link,
//       snippet: item.snippet,
//       image: item.pagemap?.cse_image?.[0]?.src,
//     }));

//     if (!articles.length) {
//       return <p className="p-4">No recent articles found for {lighthouseName}.</p>;
//     }

//     return (
//       <div className="space-y-4">
//         {articles.map((a, i) => (
//           <div key={i} className="border p-3 rounded-lg shadow-sm flex gap-4">
//             {a.image && <img src={a.image} alt="" className="w-24 h-16 object-cover rounded" />}
//             <div>
//               <a
//                 href={a.link}
//                 target="_blank"
//                 rel="noopener noreferrer"
//                 className="text-blue-600 hover:underline font-medium"
//               >
//                 {a.title}
//               </a>
//               {a.snippet && <p className="text-gray-700 text-sm mt-1">{a.snippet}</p>}
//             </div>
//           </div>
//         ))}
//       </div>
//     );
//   } catch (err: any) {
//     return <p className="p-4 text-red-500">Error fetching articles: {err.message}</p>;
//   }
// }
