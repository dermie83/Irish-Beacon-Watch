// scripts/previewStage1AsDbRows.ts
import { extractLinkedLighthouseTitles } from "../lib/fetchLighthouseList";
// import { mapStage1ToLighthouseDbRow } from "../lib/mapStage1ToLighthouseDbRow";

async function main() {
  const listPage = process.argv[2] ?? "List_of_lighthouses_in_England";
  const country = process.argv[3] ?? "England";

  const entries = await extractLinkedLighthouseTitles(listPage);
  // const nowIso = new Date().toISOString();

  // const mapped = entries.map((entry) =>
  //   mapStage1ToLighthouseDbRow(entry, country, { nowIso })
  // );

  // const missingCoords = mapped.filter(
  //   (row) => row.latitude === null || row.longitude === null
  // ).length;
  // const missingConstructed = mapped.filter(
  //   (row) => row.constructed === null
  // ).length;

  console.log(`Fetched ${entries.length} entries for ${country} from ${listPage}`);
  console.log(JSON.stringify(entries, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});